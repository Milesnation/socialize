"use client";

import React, { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Check, RefreshCw, UserPlus } from "lucide-react";
import { useSocialStore } from "@/components/providers/social-store";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { getInitials } from "@/lib/format";
import { getOptimizedMediaUrl } from "@/lib/media-url";
import type { UserProfile } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MobileSuggestedStripProps {
  /** Index of this inline timeline shelf (0 after post 10, 1 after post 20, etc.) */
  slotIndex?: number;
}

function SuggestedPersonCard({
  user,
  priority,
  onToggleFollow,
}: {
  user: UserProfile;
  priority: boolean;
  onToggleFollow: (userId: string) => void;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const optimizedAvatar = getOptimizedMediaUrl(user.avatarUrl, 256, 78);
  const showImage = Boolean(optimizedAvatar) && failedSrc !== optimizedAvatar;

  return (
    <div className="flex w-[136px] shrink-0 flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-xs">
      {/* Large Facebook-style profile picture only (no cover image, no duplicate mini avatar) */}
      <Link
        href={`/profile/${user.username}`}
        aria-label={`View ${user.name}'s profile`}
        className="relative block aspect-square w-full overflow-hidden bg-gradient-to-br from-sky-100 to-blue-100 dark:from-zinc-800 dark:to-zinc-950"
      >
        {showImage && optimizedAvatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={optimizedAvatar}
            alt={user.name}
            referrerPolicy="no-referrer"
            onError={() => setFailedSrc(optimizedAvatar)}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            className="size-full object-cover transition-transform duration-300 hover:scale-[1.03]"
          />
        ) : (
          <div className="flex size-full items-center justify-center text-xl font-bold text-primary select-none">
            {getInitials(user.name)}
          </div>
        )}
      </Link>

      {/* Name, handle & Follow button */}
      <div className="flex flex-1 flex-col justify-between gap-2 p-2.5">
        <Link href={`/profile/${user.username}`} className="min-w-0 text-left">
          <p className="flex items-center gap-1 text-[13px] font-bold leading-tight text-foreground">
            <span className="truncate">{user.name}</span>
            <VerifiedBadge verified={user.isVerified} size="xs" />
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            @{user.username}
          </p>
        </Link>

        <button
          type="button"
          onClick={() => onToggleFollow(user.id)}
          aria-pressed={Boolean(user.isFollowing)}
          className={cn(
            "inline-flex h-8 w-full items-center justify-center gap-1 rounded-xl text-xs font-semibold transition-colors",
            user.isFollowing
              ? "bg-muted text-foreground hover:bg-muted/80"
              : "bg-primary text-primary-foreground shadow-xs shadow-primary/20 hover:bg-primary/90"
          )}
        >
          {user.isFollowing ? (
            <>
              <Check className="size-3.5 stroke-[2.5]" />
              Following
            </>
          ) : (
            <>
              <UserPlus className="size-3.5" />
              {user.followsYou ? "Follow back" : "Follow"}
            </>
          )}
        </button>
      </div>
    </div>
  );
}

/**
 * Dynamic inline Suggested People shelf inserted into the timeline every 10 posts
 * on viewports without the right sidebar. Shows clean Facebook-style profile
 * picture cards using randomized unfollowed users from PostgreSQL.
 */
export function MobileSuggestedStrip({
  slotIndex = 0,
}: MobileSuggestedStripProps) {
  const { currentUser, users, suggestedPool, toggleFollow } = useSocialStore();
  const [shuffledUsers, setShuffledUsers] = useState<UserProfile[] | null>(
    null
  );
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
        setShuffledUsers(data.users);
      }
    } catch {
      // ignore transient errors
    } finally {
      setShuffling(false);
    }
  }, []);

  const slotUsers = useMemo(() => {
    const liveFollowById = new Map(
      users.map((u) => [u.id, Boolean(u.isFollowing)])
    );
    const baseList = shuffledUsers
      ? shuffledUsers
      : suggestedPool.length > 0
      ? Array.from(
          { length: Math.min(6, suggestedPool.length) },
          (_, i) => suggestedPool[(slotIndex * 6 + i) % suggestedPool.length]
        )
      : [];
    return baseList
      .filter((u) => u.id !== currentUser?.id)
      .map((u) => ({
        ...u,
        isFollowing: liveFollowById.get(u.id) ?? Boolean(u.isFollowing),
      }));
  }, [currentUser?.id, shuffledUsers, slotIndex, suggestedPool, users]);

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
        {slotUsers.map((user, idx) => (
          <SuggestedPersonCard
            key={user.id}
            user={user}
            priority={idx < 4}
            onToggleFollow={toggleFollow}
          />
        ))}
      </div>
    </section>
  );
}
