"use client";

import React from "react";
import Link from "next/link";
import {
  Bell,
  Heart,
  Mail,
  MessageCircle,
  PhoneMissed,
  RefreshCw,
  Repeat2,
  UserPlus,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button } from "@/components/ui/button";
import { RightRailMessages } from "@/components/messages/right-rail-messages";
import { useSocialStore } from "@/components/providers/social-store";
import { useNow } from "@/lib/hooks/use-now";
import { formatPostTimestamp } from "@/lib/format";
import type { NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

function NotificationMiniIcon({ type }: { type: NotificationType }) {
  switch (type) {
    case "LIKE":
      return <Heart className="size-3.5 fill-rose-500 text-rose-500" />;
    case "COMMENT":
      return <MessageCircle className="size-3.5 text-primary" />;
    case "REPOST":
      return <Repeat2 className="size-3.5 text-emerald-500" />;
    case "FOLLOW":
      return <UserPlus className="size-3.5 text-sky-500" />;
    case "MESSAGE":
      return <Mail className="size-3.5 text-indigo-500" />;
    case "MISSED_CALL":
      return <PhoneMissed className="size-3.5 text-amber-500" />;
  }
}

export function RightSidebar() {
  const {
    suggestedUsers,
    shuffleSuggestedUsers,
    toggleFollow,
    isAuthenticated,
    notifications,
    markNotificationRead,
  } = useSocialStore();
  const nowMs = useNow(60_000);

  const recentNotifications = notifications.slice(0, 3);

  return (
    <aside className="sticky top-20 hidden h-fit w-[296px] shrink-0 flex-col gap-4 xl:flex">
      {/* Right-Rail Messages Card (inspired by design/website-ui.png) */}
      <RightRailMessages />

      {/* Who to Follow Card */}
      <section aria-labelledby="who-to-follow-heading" className="surface-card p-4">
        <div className="flex items-center justify-between">
          <h2
            id="who-to-follow-heading"
            className="text-[15px] font-bold text-foreground"
          >
            Who to Follow
          </h2>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={shuffleSuggestedUsers}
            aria-label="Refresh suggested users"
            className="rounded-lg text-muted-foreground hover:text-foreground"
          >
            <RefreshCw className="size-3.5" />
          </Button>
        </div>

        <div className="mt-3 flex flex-col gap-3">
          {suggestedUsers.length > 0 ? (
            suggestedUsers.map((user) => (
              <div
                key={user.id}
                className="flex items-center justify-between gap-2.5"
              >
                <Link
                  href={`/profile/${user.username}`}
                  className="group flex min-w-0 flex-1 items-center gap-2.5"
                >
                  <UserAvatar
                    src={user.avatarUrl}
                    name={user.name}
                    size="sm"
                    priority
                  />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      <span className="truncate">{user.name}</span>
                      <VerifiedBadge verified={user.isVerified} size="xs" />
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      @{user.username}
                    </p>
                  </div>
                </Link>
                <Button
                  type="button"
                  size="sm"
                  variant={user.isFollowing ? "secondary" : "default"}
                  onClick={() => toggleFollow(user.id)}
                  className={cn(
                    "h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold",
                    !user.isFollowing && "shadow-xs shadow-primary/20"
                  )}
                >
                  {user.isFollowing
                    ? "Following"
                    : user.followsYou
                    ? "Follow back"
                    : "Follow"}
                </Button>
              </div>
            ))
          ) : (
            <p className="py-3 text-center text-xs text-muted-foreground">
              You follow everyone in the community right now!
            </p>
          )}
        </div>

        <div className="mt-3 border-t border-border/70 pt-2.5">
          <Link
            href="/search?tab=users"
            className="block text-xs font-semibold text-primary hover:underline"
          >
            Discover more people →
          </Link>
        </div>
      </section>

      {/* Recent Notifications Preview (Signed-in) */}
      {isAuthenticated && (
        <section aria-labelledby="recent-activity-heading" className="surface-card p-4">
          <div className="flex items-center justify-between">
            <h2
              id="recent-activity-heading"
              className="flex items-center gap-1.5 text-[15px] font-bold text-foreground"
            >
              <Bell className="size-4 text-primary" />
              Recent Activity
            </h2>
            <Link
              href="/notifications"
              className="text-xs font-semibold text-primary hover:underline"
            >
              View all
            </Link>
          </div>

          <div className="mt-3 flex flex-col gap-2">
            {recentNotifications.map((notif) => {
              const targetHref =
                notif.type === "FOLLOW"
                  ? `/profile/${notif.actor.username}`
                  : notif.type === "MESSAGE" || notif.type === "MISSED_CALL"
                  ? "/messages"
                  : notif.post
                  ? `/post/${notif.post.id}${
                      notif.comment ? `#comment-${notif.comment.id}` : ""
                    }`
                  : "/notifications";

              const verb =
                notif.type === "FOLLOW"
                  ? notif.isFollowBack
                    ? "followed you back"
                    : "followed you"
                  : notif.type === "LIKE"
                  ? "liked your post"
                  : notif.type === "REPOST"
                  ? "reposted your post"
                  : notif.type === "MESSAGE"
                  ? "sent you a message"
                  : notif.type === "MISSED_CALL"
                  ? "tried calling you"
                  : "commented on your post";

              return (
                <Link
                  key={notif.id}
                  href={targetHref}
                  onClick={() => markNotificationRead(notif.id)}
                  className={cn(
                    "flex items-start gap-2.5 rounded-xl p-2 transition-colors hover:bg-muted/70",
                    !notif.read && "bg-accent/55 dark:bg-accent/35"
                  )}
                >
                  <div className="relative shrink-0">
                    <UserAvatar
                      src={notif.actor.avatarUrl}
                      name={notif.actor.name}
                      size="xs"
                    />
                    <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-card ring-2 ring-card">
                      <NotificationMiniIcon type={notif.type} />
                    </span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 text-xs leading-snug text-foreground">
                      <span className="font-semibold">{notif.actor.name}</span>
                      {notif.actor.isVerified && (
                        <VerifiedBadge verified size="xs" className="ml-0.5" />
                      )}{" "}
                      <span className="text-muted-foreground">{verb}</span>
                    </p>
                    {notif.comment && (
                      <p className="mt-0.5 line-clamp-1 text-[11px] italic text-muted-foreground">
                        &ldquo;{notif.comment.content}&rdquo;
                      </p>
                    )}
                    <p className="mt-0.5 text-[10px] text-muted-foreground/80">
                      {formatPostTimestamp(notif.createdAt, nowMs)}
                    </p>
                  </div>
                  {!notif.read && (
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                  )}
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </aside>
  );
}
