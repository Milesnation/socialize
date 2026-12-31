"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Globe, Loader2, RefreshCw, Users } from "lucide-react";
import { PostCard } from "@/components/posts/post-card";
import { MobileSuggestedStrip } from "@/components/posts/mobile-suggested-strip";
import { StoriesTray } from "@/components/stories/stories-tray";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSocialStore } from "@/components/providers/social-store";
import type { FeedTab } from "@/lib/types";
import { cn } from "@/lib/utils";

const PostComposer = dynamic(
  () => import("@/components/posts/post-composer").then((m) => m.PostComposer),
  {
    ssr: false,
    loading: () => <Skeleton className="h-32 w-full rounded-2xl" />,
  }
);

export function FeedStream() {
  const {
    posts,
    nextPostsCursor,
    loadingMorePosts,
    loadMorePosts,
    users,
    currentUser,
    isAuthenticated,
    loading,
    bootstrapError,
    refreshBootstrap,
    openAuthModal,
  } = useSocialStore();
  const [activeTab, setActiveTab] = useState<FeedTab>("global");
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const followingIds = useMemo(
    () => new Set(users.filter((u) => u.isFollowing).map((u) => u.id)),
    [users]
  );

  const visiblePosts = useMemo(() => {
    if (activeTab === "global" || !isAuthenticated || !currentUser) {
      return posts;
    }
    return posts.filter(
      (post) =>
        post.authorId === currentUser.id ||
        followingIds.has(post.authorId) ||
        (post.repostedBy && followingIds.has(post.repostedBy.id))
    );
  }, [activeTab, currentUser, followingIds, isAuthenticated, posts]);

  // Infinite scroll trigger using IntersectionObserver
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !nextPostsCursor || loadingMorePosts) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMorePosts();
        }
      },
      { rootMargin: "400px 0px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [loadMorePosts, loadingMorePosts, nextPostsCursor]);

  return (
    <div className="flex flex-col gap-4">
      {/* 24-hour Stories portrait card strip */}
      <StoriesTray />

      {/* Desktop/Tablet inline Post Composer OR subtle Guest banner */}
      {isAuthenticated ? (
        <div className="hidden md:block">
          <PostComposer variant="inline" />
        </div>
      ) : (
        <div className="surface-card flex flex-col items-start justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Browsing Socialize in read-only mode
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Sign in with Google or email + 6-digit code to publish posts, comment, and follow creators.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openAuthModal("sign-in")}
              className={cn(
                buttonVariants({ variant: "default", size: "sm" }),
                "rounded-full px-4 font-semibold"
              )}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => openAuthModal("sign-up")}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "rounded-full px-4 font-medium"
              )}
            >
              Create Account
            </button>
          </div>
        </div>
      )}

      {/* Feed Tabs (iOS Liquid Glass sliding segmented pill) */}
      <div className="flex items-center justify-between gap-2 px-0.5">
        <div
          role="tablist"
          aria-label="Feed view"
          className="liquid-glass-shell relative inline-grid items-center rounded-full p-1"
          style={{
            gridTemplateColumns: isAuthenticated ? "1fr 1fr" : "1fr",
          }}
        >
          {/* Sliding Liquid Glass active pill */}
          <span
            aria-hidden="true"
            className="liquid-glass-lens pointer-events-none absolute inset-y-1 left-1 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
            style={{
              width: isAuthenticated
                ? "calc((100% - 0.5rem) / 2)"
                : "calc(100% - 0.5rem)",
              transform: `translate3d(${
                isAuthenticated && activeTab === "following" ? "100%" : "0%"
              }, 0, 0)`,
            }}
          />

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "global"}
            onClick={() => setActiveTab("global")}
            className={cn(
              "relative z-10 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
              activeTab === "global"
                ? "text-primary"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Globe className="size-3.5" />
            Global
          </button>

          {isAuthenticated && (
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "following"}
              onClick={() => setActiveTab("following")}
              className={cn(
                "relative z-10 inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
                activeTab === "following"
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Users className="size-3.5" />
              Following
            </button>
          )}
        </div>
      </div>

      {/* Feed Cards */}
      {loading && visiblePosts.length === 0 ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-56 w-full rounded-2xl" />
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      ) : bootstrapError && visiblePosts.length === 0 ? (
        <div className="surface-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
            <RefreshCw className="size-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-foreground">
            Couldn&apos;t load your feed yet
          </h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            The server may be waking up or your connection flickered. Tap below to reload your feed.
          </p>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => void refreshBootstrap()}
            className="mt-4 rounded-full px-5 font-semibold"
          >
            <RefreshCw className="size-3.5" />
            Retry
          </Button>
        </div>
      ) : visiblePosts.length > 0 ? (
        <div className="flex flex-col gap-4">
          {visiblePosts.map((post, idx) => (
            <React.Fragment key={post.id}>
              <PostCard
                post={post}
                priority={idx < 2}
                deferRender={idx >= 2}
              />
              {(idx + 1) % 10 === 0 && (
                <MobileSuggestedStrip
                  slotIndex={Math.floor((idx + 1) / 10) - 1}
                />
              )}
            </React.Fragment>
          ))}

          {nextPostsCursor && (
            <div ref={sentinelRef} className="flex justify-center py-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={loadingMorePosts}
                onClick={() => void loadMorePosts()}
                className="rounded-full px-5 text-xs font-semibold"
              >
                {loadingMorePosts ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    Loading more posts…
                  </>
                ) : (
                  "Load more posts"
                )}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="surface-card flex flex-col items-center justify-center px-6 py-14 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
            <Users className="size-6" />
          </div>
          <h3 className="mt-4 text-base font-bold text-foreground">
            Your Following feed is quiet
          </h3>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            Follow a few creators from &ldquo;Who to Follow&rdquo; or switch to the Global feed to discover fresh posts.
          </p>
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={() => setActiveTab("global")}
            className="mt-4 rounded-full px-5 font-semibold"
          >
            Browse Global Feed
          </Button>
        </div>
      )}
    </div>
  );
}
