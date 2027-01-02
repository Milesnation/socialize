"use client";

import React, { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FileText, Search as SearchIcon, Users, X } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button } from "@/components/ui/button";
import { PostCard } from "@/components/posts/post-card";
import { Skeleton } from "@/components/ui/skeleton";
import { useSocialStore } from "@/components/providers/social-store";
import { formatCompactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const initialTab = searchParams.get("tab") === "users" ? "users" : "posts";

  const { posts, users, currentUser, toggleFollow } = useSocialStore();
  const [query, setQuery] = useState(initialQuery);
  const [tab, setTab] = useState<"posts" | "users">(initialTab);

  const normalized = query.trim().toLowerCase();

  const matchingPosts = useMemo(() => {
    if (!normalized) return posts;
    return posts.filter(
      (p) =>
        (p.content?.toLowerCase().includes(normalized) ?? false) ||
        p.author.name.toLowerCase().includes(normalized) ||
        p.author.username.toLowerCase().includes(normalized)
    );
  }, [normalized, posts]);

  const matchingUsers = useMemo(() => {
    if (!normalized) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(normalized) ||
        u.username.toLowerCase().includes(normalized) ||
        (u.bio?.toLowerCase().includes(normalized) ?? false)
    );
  }, [normalized, users]);

  return (
    <div className="flex flex-col gap-4">
      {/* Search Bar & Tabs */}
      <div className="surface-card p-4 sm:p-5">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search users by name or @handle, or posts by keyword..."
            aria-label="Search posts and users"
            className="h-11 w-full rounded-full border border-border/80 bg-muted/60 pl-11 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary/45 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-3 inline-flex size-6 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label="Search results category"
          className="mt-3.5 flex items-center gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "posts"}
            onClick={() => setTab("posts")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
              tab === "posts"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            <FileText className="size-3.5" />
            Posts
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "users"}
            onClick={() => setTab("users")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors",
              tab === "users"
                ? "bg-primary text-primary-foreground shadow-xs"
                : "bg-muted text-muted-foreground hover:text-foreground"
            )}
          >
            <Users className="size-3.5" />
            People
          </button>
        </div>
      </div>

      {/* Results */}
      {tab === "posts" ? (
        matchingPosts.length > 0 ? (
          <div className="flex flex-col gap-4">
            {matchingPosts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <div className="surface-card px-6 py-14 text-center">
            <p className="text-sm font-bold text-foreground">
              No posts matching &ldquo;{query}&rdquo;
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Try searching a different keyword or check the People tab.
            </p>
          </div>
        )
      ) : matchingUsers.length > 0 ? (
        <div className="flex flex-col gap-3">
          {matchingUsers.map((user, idx) => {
            const isSelf = currentUser?.id === user.id;
            return (
              <div
                key={user.id}
                className="surface-card flex items-start justify-between gap-3 p-4"
              >
                <Link
                  href={`/profile/${user.username}`}
                  className="group flex min-w-0 flex-1 items-start gap-3"
                >
                  <UserAvatar
                    src={user.avatarUrl}
                    name={user.name}
                    size="lg"
                    priority={idx < 8}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1">
                      <p className="truncate text-[15px] font-bold text-foreground group-hover:text-primary">
                        {user.name}
                      </p>
                      <VerifiedBadge verified={user.isVerified} size="sm" />
                      <span className="ml-0.5 text-xs text-muted-foreground">
                        @{user.username}
                      </span>
                    </div>
                    {user.bio && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {user.bio}
                      </p>
                    )}
                    <p className="mt-1.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                      {formatCompactNumber(user.followersCount)} followers ·{" "}
                      {formatCompactNumber(user.postsCount)} posts
                    </p>
                  </div>
                </Link>

                {!isSelf && (
                  <Button
                    type="button"
                    size="sm"
                    variant={user.isFollowing ? "secondary" : "default"}
                    onClick={() => toggleFollow(user.id)}
                    className="h-8 shrink-0 rounded-full px-4 text-xs font-semibold"
                  >
                    {user.isFollowing
                      ? "Following"
                      : user.followsYou
                      ? "Follow back"
                      : "Follow"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="surface-card px-6 py-14 text-center">
          <p className="text-sm font-bold text-foreground">
            No people matching &ldquo;{query}&rdquo;
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Check the spelling or search by display name.
          </p>
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-4">
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      }
    >
      <SearchContent />
    </Suspense>
  );
}
