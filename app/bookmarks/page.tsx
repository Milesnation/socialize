"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { Bookmark, Lock } from "lucide-react";
import { PostCard } from "@/components/posts/post-card";
import { buttonVariants } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";
import type { PostDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function BookmarksPage() {
  const { posts, isAuthenticated, mergePosts } = useSocialStore();

  useEffect(() => {
    if (!isAuthenticated) return;
    const controller = new AbortController();
    fetch("/api/posts?bookmarked=1&limit=50", {
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok || controller.signal.aborted) return;
        const data = (await res.json()) as { posts?: PostDTO[] };
        if (Array.isArray(data.posts) && !controller.signal.aborted) {
          mergePosts(data.posts);
        }
      })
      .catch(() => undefined);

    return () => controller.abort();
  }, [isAuthenticated, mergePosts]);

  if (!isAuthenticated) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">
          Sign in to view your Bookmarks
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          Saved posts are private to your account and synced across devices.
        </p>
        <Link
          href="/auth/sign-in"
          className={cn(
            buttonVariants({ variant: "default" }),
            "mt-5 rounded-full px-6 font-semibold"
          )}
        >
          Sign In
        </Link>
      </div>
    );
  }

  const bookmarkedPosts = posts.filter((p) => p.viewerHasBookmarked);

  return (
    <div className="flex flex-col gap-4">
      <div className="surface-card flex items-center justify-between p-4 sm:p-5">
        <div>
          <h1 className="text-lg font-bold text-foreground">Bookmarks</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Private collection — only visible to you.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-xs font-semibold text-primary tabular-nums">
          <Bookmark className="size-3.5 fill-current" />
          {bookmarkedPosts.length} saved
        </span>
      </div>

      {bookmarkedPosts.length > 0 ? (
        <div className="flex flex-col gap-4">
          {bookmarkedPosts.map((post, idx) => (
            <PostCard key={post.id} post={post} priority={idx < 2} />
          ))}
        </div>
      ) : (
        <div className="surface-card flex flex-col items-center px-6 py-14 text-center">
          <Bookmark className="size-8 text-muted-foreground/60" />
          <h2 className="mt-3 text-base font-bold text-foreground">
            No saved posts yet
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Tap the bookmark icon on any post to keep it here for later.
          </p>
          <Link
            href="/"
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "mt-4 rounded-full"
            )}
          >
            Explore Feed
          </Link>
        </div>
      )}
    </div>
  );
}
