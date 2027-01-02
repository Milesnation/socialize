"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  Heart,
  Lock,
  Mail,
  MessageCircle,
  PhoneMissed,
  Repeat2,
  UserPlus,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";
import { useNow } from "@/lib/hooks/use-now";
import { formatPostTimestamp } from "@/lib/format";
import type { NotificationType } from "@/lib/types";
import { cn } from "@/lib/utils";

function NotificationIconBadge({ type }: { type: NotificationType }) {
  switch (type) {
    case "LIKE":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-rose-500/15 text-rose-500">
          <Heart className="size-3.5 fill-current" />
        </span>
      );
    case "COMMENT":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-primary/15 text-primary">
          <MessageCircle className="size-3.5" />
        </span>
      );
    case "REPOST":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500">
          <Repeat2 className="size-3.5" />
        </span>
      );
    case "FOLLOW":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-sky-500/15 text-sky-500">
          <UserPlus className="size-3.5" />
        </span>
      );
    case "MESSAGE":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-indigo-500/15 text-indigo-500">
          <Mail className="size-3.5" />
        </span>
      );
    case "MISSED_CALL":
      return (
        <span className="flex size-6 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
          <PhoneMissed className="size-3.5" />
        </span>
      );
  }
}

export default function NotificationsPage() {
  const {
    isAuthenticated,
    notifications,
    unreadNotificationsCount,
    markNotificationRead,
    markAllNotificationsRead,
    openAuthModal,
  } = useSocialStore();
  const nowMs = useNow(60_000);
  const [filter, setFilter] = useState<"all" | "unread">("all");

  // Auto-mark notifications as read as soon as the user opens or views this tab
  useEffect(() => {
    if (!isAuthenticated || unreadNotificationsCount === 0) return;
    void markAllNotificationsRead({ silent: true });
  }, [isAuthenticated, markAllNotificationsRead, unreadNotificationsCount]);

  if (!isAuthenticated) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <div className="flex size-12 items-center justify-center rounded-2xl bg-accent text-primary">
          <Lock className="size-6" />
        </div>
        <h1 className="mt-4 text-lg font-bold text-foreground">
          Sign in to view notifications
        </h1>
        <p className="mt-1 max-w-sm text-sm text-muted-foreground">
          See follows, likes, reposts, and exact comment replies in real time.
        </p>
        <button
          type="button"
          onClick={() => openAuthModal("sign-in", "view notifications")}
          className={cn(
            buttonVariants({ variant: "default" }),
            "mt-5 rounded-full px-6 font-semibold"
          )}
        >
          Sign In
        </button>
      </div>
    );
  }

  const visibleNotifications =
    filter === "unread"
      ? notifications.filter((n) => !n.read)
      : notifications;

  return (
    <div className="flex flex-col gap-4">
      {/* Header Bar */}
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
        <div>
          <h1 className="text-lg font-bold text-foreground">Notifications</h1>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {unreadNotificationsCount > 0
              ? `${unreadNotificationsCount} unread alert${unreadNotificationsCount > 1 ? "s" : ""}`
              : "You're all caught up"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div
            role="tablist"
            aria-label="Filter notifications"
            className="inline-flex rounded-full bg-muted p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === "all"}
              onClick={() => setFilter("all")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                filter === "all"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground"
              )}
            >
              All
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === "unread"}
              onClick={() => setFilter("unread")}
              className={cn(
                "rounded-full px-3 py-1 text-xs font-semibold transition-colors",
                filter === "unread"
                  ? "bg-card text-foreground shadow-2xs"
                  : "text-muted-foreground"
              )}
            >
              Unread
            </button>
          </div>

          {unreadNotificationsCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void markAllNotificationsRead()}
              className="rounded-full text-xs font-semibold"
            >
              <CheckCheck className="size-3.5 text-primary" />
              Mark all read
            </Button>
          )}
        </div>
      </div>

      {/* Notification Cards */}
      {visibleNotifications.length > 0 ? (
        <div className="flex flex-col gap-2.5">
          {visibleNotifications.map((notif) => {
            const href =
              notif.type === "FOLLOW"
                ? `/profile/${notif.actor.username}`
                : notif.type === "MESSAGE" || notif.type === "MISSED_CALL"
                ? "/messages"
                : notif.post
                ? `/post/${notif.post.id}${
                    notif.comment ? `#comment-${notif.comment.id}` : ""
                  }`
                : "/";

            const actionLabel =
              notif.type === "FOLLOW"
                ? notif.isFollowBack
                  ? "followed you back"
                  : "started following you"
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
                href={href}
                onClick={() => markNotificationRead(notif.id)}
                className={cn(
                  "surface-card group flex items-start gap-3.5 p-4 transition-colors hover:border-primary/35",
                  !notif.read &&
                    "border-primary/25 bg-accent/40 dark:bg-accent/25"
                )}
              >
                <div className="relative shrink-0">
                  <UserAvatar
                    src={notif.actor.avatarUrl}
                    name={notif.actor.name}
                    size="md"
                  />
                  <div className="absolute -right-1 -bottom-1 rounded-full bg-card p-0.5">
                    <NotificationIconBadge type={notif.type} />
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm leading-snug text-foreground">
                      <span className="font-bold group-hover:text-primary transition-colors">
                        {notif.actor.name}
                      </span>
                      {notif.actor.isVerified && (
                        <VerifiedBadge verified size="xs" className="ml-0.5" />
                      )}{" "}
                      <span className="text-muted-foreground">
                        @{notif.actor.username}
                      </span>{" "}
                      <span>{actionLabel}</span>
                    </p>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[11px] text-muted-foreground">
                        {formatPostTimestamp(notif.createdAt, nowMs)}
                      </span>
                      {!notif.read && (
                        <span
                          aria-label="Unread"
                          className="size-2.5 rounded-full bg-primary"
                        />
                      )}
                    </div>
                  </div>

                  {/* Specific Comment Callout (required by spec!) */}
                  {notif.comment && (
                    <div className="mt-2.5 rounded-xl border border-primary/20 bg-card/90 px-3.5 py-2.5 text-sm text-foreground">
                      <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-primary">
                        Comment
                      </span>
                      &ldquo;{notif.comment.content}&rdquo;
                    </div>
                  )}

                  {/* Referenced Post Context */}
                  {notif.post && (
                    <div className="mt-2 flex items-center gap-3 rounded-xl bg-muted/65 p-2.5">
                      {notif.post.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={notif.post.imageUrl}
                          alt="Post thumbnail"
                          className="size-11 shrink-0 rounded-lg object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                          On your post
                        </span>
                        <p className="line-clamp-2 text-xs text-foreground/85">
                          {notif.post.content || "Photo post"}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      ) : (
        <div className="surface-card flex flex-col items-center px-6 py-14 text-center">
          <Bell className="size-8 text-muted-foreground/60" />
          <h2 className="mt-3 text-base font-bold text-foreground">
            {filter === "unread" ? "No unread notifications" : "No notifications yet"}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            When people follow you, like, repost, or comment on your posts, you&apos;ll see it here.
          </p>
        </div>
      )}
    </div>
  );
}
