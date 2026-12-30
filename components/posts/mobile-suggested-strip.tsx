"use client";

import React from "react";
import Link from "next/link";
import { Check, Plus, RefreshCw } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useSocialStore } from "@/components/providers/social-store";
import { cn } from "@/lib/utils";

/**
 * Mobile-only horizontal suggested creators strip inspired by the breezy
 * rounded-portrait rhythm at the top of design/mobile.png, scoped strictly
 * to Socialize's Suggested Users feature (no fake Stories).
 */
export function MobileSuggestedStrip() {
  const {
    currentUser,
    isAuthenticated,
    suggestedUsers,
    toggleFollow,
    shuffleSuggestedUsers,
    setComposerOpen,
    requireAuth,
  } = useSocialStore();

  return (
    <section aria-label="Suggested creators" className="md:hidden">
      <div className="mb-2 flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold text-muted-foreground">
          Suggested People
        </h2>
        <button
          type="button"
          onClick={shuffleSuggestedUsers}
          className="inline-flex items-center gap-1 text-xs font-semibold text-primary"
        >
          <RefreshCw className="size-3" />
          Shuffle
        </button>
      </div>

      <div className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto pb-1">
        {/* Quick Create Post tile (mirroring first tile of mobile reference) */}
        <button
          type="button"
          onClick={() => {
            if (requireAuth("create a post")) setComposerOpen(true);
          }}
          className="flex w-[86px] shrink-0 flex-col items-center justify-center rounded-2xl border border-border/70 bg-card/95 p-2.5 shadow-xs transition-transform active:scale-95"
        >
          <div className="relative">
            <UserAvatar
              src={currentUser?.avatarUrl}
              name={currentUser?.name ?? "You"}
              size="lg"
            />
            <span className="absolute -right-0.5 -bottom-0.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
              <Plus className="size-3.5 stroke-[2.5]" />
            </span>
          </div>
          <span className="mt-2 truncate text-[11px] font-semibold text-foreground">
            {isAuthenticated ? "New Post" : "Sign In"}
          </span>
        </button>

        {/* Suggested creator cards */}
        {suggestedUsers.map((user) => (
          <div
            key={user.id}
            className="relative flex h-[112px] w-[96px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs"
          >
            {/* Subtle cover backdrop */}
            {user.bannerUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={user.bannerUrl}
                alt=""
                aria-hidden="true"
                className="absolute inset-0 size-full object-cover"
              />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-slate-950/15" />

            <div className="relative z-10 flex items-start justify-between p-2">
              <Link
                href={`/profile/${user.username}`}
                aria-label={`View ${user.name}'s profile`}
              >
                <UserAvatar
                  src={user.avatarUrl}
                  name={user.name}
                  size="xs"
                  className="ring-2 ring-white/90"
                />
              </Link>
              <button
                type="button"
                onClick={() => toggleFollow(user.id)}
                aria-pressed={Boolean(user.isFollowing)}
                aria-label={
                  user.isFollowing
                    ? `Unfollow ${user.name}`
                    : user.followsYou
                    ? `Follow ${user.name} back`
                    : `Follow ${user.name}`
                }
                className={cn(
                  "inline-flex size-6 items-center justify-center rounded-full backdrop-blur-md transition-colors",
                  user.isFollowing
                    ? "bg-emerald-500 text-white"
                    : "bg-white/25 text-white hover:bg-primary"
                )}
              >
                {user.isFollowing ? (
                  <Check className="size-3.5 stroke-[2.5]" />
                ) : (
                  <Plus className="size-3.5 stroke-[2.5]" />
                )}
              </button>
            </div>

            <Link
              href={`/profile/${user.username}`}
              className="relative z-10 px-2 pb-2 text-left"
            >
              <p className="truncate text-[11px] font-bold text-white drop-shadow-xs">
                {user.name.split(" ")[0]}
              </p>
              <p className="truncate text-[10px] text-white/80">
                @{user.username}
              </p>
            </Link>
          </div>
        ))}
      </div>
    </section>
  );
}
