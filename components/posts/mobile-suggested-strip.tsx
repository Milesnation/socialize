"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Plus, RefreshCw } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { useSocialStore } from "@/components/providers/social-store";
import type { UserProfile } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MobileSuggestedStripProps {
  /** Index of this inline timeline shelf (0 after post 5, 1 after post 10, etc.) */
  slotIndex?: number;
}

/**
 * Dynamic inline Suggested People shelf inserted into the timeline every 5 posts
 * on viewports without the right sidebar. Fetches randomized unfollowed users
 * directly from PostgreSQL on mount and whenever Shuffle is tapped.
 */
export function MobileSuggestedStrip({
  slotIndex = 0,
}: MobileSuggestedStripProps) {
  const { currentUser, users, toggleFollow } = useSocialStore();
  const [fetchedUsers, setFetchedUsers] = useState<UserProfile[]>([]);
  const [shuffling, setShuffling] = useState(false);

  const loadRandomUsers = useCallback(async () => {
    setShuffling(true);
    try {
      const res = await fetch("/api/users/suggested?limit=6", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return;
      const data = (await res.json()) as { users?: UserProfile[] };
      if (Array.isArray(data.users)) {
        setFetchedUsers(data.users);
      }
    } catch {
      // ignore transient errors
    } finally {
      setShuffling(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/users/suggested?limit=6", {
      cache: "no-store",
      credentials: "same-origin",
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ users?: UserProfile[] }>) : null
      )
      .then((data) => {
        if (!cancelled && Array.isArray(data?.users)) {
          setFetchedUsers(data.users);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, slotIndex]);

  const slotUsers = useMemo(() => {
    const liveFollowById = new Map(
      users.map((u) => [u.id, Boolean(u.isFollowing)])
    );
    return fetchedUsers
      .filter((u) => u.id !== currentUser?.id)
      .map((u) => ({
        ...u,
        isFollowing: liveFollowById.get(u.id) ?? Boolean(u.isFollowing),
      }));
  }, [currentUser?.id, fetchedUsers, users]);

  if (slotUsers.length === 0) return null;

  return (
    <section
      aria-label="Suggested people"
      className="surface-card p-3.5 xl:hidden"
    >
      <div className="mb-2.5 flex items-center justify-between px-0.5">
        <div>
          <h2 className="text-xs font-bold text-foreground">
            Suggested People
          </h2>
          <p className="text-[11px] text-muted-foreground">
            Creators you might want to follow
          </p>
        </div>
        <button
          type="button"
          disabled={shuffling}
          onClick={() => void loadRandomUsers()}
          className="inline-flex items-center gap-1 rounded-full bg-muted/70 px-2.5 py-1 text-xs font-semibold text-primary transition-colors hover:bg-muted disabled:opacity-50"
        >
          <RefreshCw className={cn("size-3", shuffling && "animate-spin")} />
          Shuffle
        </button>
      </div>

      <div className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto pb-0.5">
        {slotUsers.map((user) => (
          <div
            key={user.id}
            className="relative flex h-[116px] w-[100px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs"
          >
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
