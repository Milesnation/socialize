"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  Bookmark,
  Home,
  MessageCircle,
  PenSquare,
  Search,
  Settings,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { formatCompactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

export function LeftSidebar() {
  const pathname = usePathname();
  const {
    currentUser,
    isAuthenticated,
    unreadNotificationsCount,
    setComposerOpen,
    openAuthModal,
    requireAuth,
  } = useSocialStore();
  const { totalUnreadMessages } = useMessengerStore();

  const navItems = [
    { label: "Feed", href: "/", icon: Home, matchExact: true },
    {
      label: "Messages",
      href: "/messages",
      icon: MessageCircle,
      badge: isAuthenticated ? totalUnreadMessages : 0,
      protected: true,
    },
    { label: "Explore", href: "/search", icon: Search },
    {
      label: "Notifications",
      href: "/notifications",
      icon: Bell,
      badge: isAuthenticated ? unreadNotificationsCount : 0,
      protected: true,
    },
    {
      label: "Bookmarks",
      href: "/bookmarks",
      icon: Bookmark,
      protected: true,
    },
    {
      label: "Profile",
      href: currentUser ? `/profile/${currentUser.username}` : "/auth/sign-in",
      icon: UserIcon,
      matchPrefix: "/profile",
      protected: true,
    },
    {
      label: "Settings",
      href: "/settings",
      icon: Settings,
      protected: true,
    },
    ...(currentUser?.isAdmin
      ? [
          {
            label: "Verifications",
            href: "/admin/verifications",
            icon: BadgeCheck,
            protected: true,
          },
        ]
      : []),
  ];

  return (
    <aside className="sticky top-20 hidden h-fit w-[256px] shrink-0 flex-col gap-4 lg:flex">
      {/* Top Card: Mini Profile OR Guest Auth Card */}
      {isAuthenticated && currentUser ? (
        <div className="surface-card p-4">
          <Link
            href={`/profile/${currentUser.username}`}
            className="group flex items-center gap-3"
          >
            <UserAvatar
              src={currentUser.avatarUrl}
              name={currentUser.name}
              size="lg"
              ring
            />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 text-[15px] font-bold text-foreground group-hover:text-primary transition-colors">
                <span className="truncate">{currentUser.name}</span>
                <VerifiedBadge verified={currentUser.isVerified} size="sm" />
              </p>
              <p className="truncate text-xs text-muted-foreground">
                @{currentUser.username}
              </p>
            </div>
          </Link>

          <div className="mt-4 grid grid-cols-3 gap-2 border-t border-border/70 pt-3.5 text-center">
            <Link
              href={`/profile/${currentUser.username}`}
              className="rounded-lg py-1 transition-colors hover:bg-muted/60"
            >
              <p className="text-sm font-bold text-foreground tabular-nums">
                {formatCompactNumber(currentUser.followersCount)}
              </p>
              <p className="text-[11px] text-muted-foreground">Followers</p>
            </Link>
            <Link
              href={`/profile/${currentUser.username}`}
              className="rounded-lg py-1 transition-colors hover:bg-muted/60"
            >
              <p className="text-sm font-bold text-foreground tabular-nums">
                {formatCompactNumber(currentUser.followingCount)}
              </p>
              <p className="text-[11px] text-muted-foreground">Following</p>
            </Link>
            <Link
              href={`/profile/${currentUser.username}`}
              className="rounded-lg py-1 transition-colors hover:bg-muted/60"
            >
              <p className="text-sm font-bold text-foreground tabular-nums">
                {formatCompactNumber(currentUser.postsCount)}
              </p>
              <p className="text-[11px] text-muted-foreground">Posts</p>
            </Link>
          </div>
        </div>
      ) : (
        <div className="surface-card p-5">
          <div className="inline-flex size-10 items-center justify-center rounded-xl bg-accent text-primary">
            <Sparkles className="size-5" />
          </div>
          <h2 className="mt-3 text-base font-bold text-foreground">
            Join Socialize
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Share photos & thoughts, follow creators, bookmark favorites, and join the conversation.
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => openAuthModal("sign-up")}
              className={cn(
                buttonVariants({ variant: "default" }),
                "h-9 w-full rounded-xl font-semibold shadow-sm shadow-primary/20"
              )}
            >
              Create Account
            </button>
            <button
              type="button"
              onClick={() => openAuthModal("sign-in")}
              className={cn(
                buttonVariants({ variant: "outline" }),
                "h-9 w-full rounded-xl font-medium"
              )}
            >
              Sign In
            </button>
          </div>
        </div>
      )}

      {/* Navigation Card */}
      <nav aria-label="Primary" className="surface-card p-3">
        <ul className="flex flex-col gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.matchExact
              ? pathname === item.href
              : item.matchPrefix
              ? pathname.startsWith(item.matchPrefix) &&
                (!currentUser || pathname === `/profile/${currentUser.username}`)
              : pathname.startsWith(item.href);

            return (
              <li key={item.label}>
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  onClick={(e) => {
                    if (item.protected && !isAuthenticated) {
                      e.preventDefault();
                      requireAuth(`view ${item.label.toLowerCase()}`);
                    }
                  }}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25"
                      : "text-foreground/80 hover:bg-muted/70 hover:text-foreground"
                  )}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="size-[18px]" />
                    <span>{item.label}</span>
                  </span>
                  {item.badge && item.badge > 0 ? (
                    <span
                      className={cn(
                        "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums",
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-rose-500 text-white"
                      )}
                    >
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>

        <div className="mt-3 border-t border-border/70 pt-3">
          <Button
            type="button"
            onClick={() => {
              if (requireAuth("create a post")) setComposerOpen(true);
            }}
            className="h-10 w-full rounded-xl font-semibold shadow-sm shadow-primary/20"
          >
            <PenSquare className="size-4" />
            New Post
          </Button>
        </div>
      </nav>

      {/* Subtle Footer */}
      <p className="px-2 text-[11px] leading-relaxed text-muted-foreground/80">
        Socialize · © 2026
      </p>
    </aside>
  );
}
