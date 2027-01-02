"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  Bookmark,
  ChevronDown,
  LogIn,
  LogOut,
  MessageCircle,
  Search,
  Settings,
  User as UserIcon,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { cn } from "@/lib/utils";

export function DesktopHeader() {
  const router = useRouter();
  const {
    currentUser,
    isAuthenticated,
    unreadNotificationsCount,
    openAuthModal,
    signOut,
  } = useSocialStore();
  const { totalUnreadMessages } = useMessengerStore();
  const [query, setQuery] = useState("");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    router.push(trimmed ? `/search?q=${encodeURIComponent(trimmed)}` : "/search");
  };

  return (
    <header className="sticky top-0 z-30 hidden h-16 border-b border-border/80 bg-card md:block">
      <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-4 px-5">
        {/* Left: Brand */}
        <div className="flex w-[240px] shrink-0 items-center">
          <Link
            href="/"
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl"
          >
            <BrandMark />
          </Link>
        </div>

        {/* Center: Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          className="relative mx-auto w-full max-w-[560px] flex-1"
        >
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            id="header-search"
            name="q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search posts and people..."
            aria-label="Search posts and people"
            className="h-10 w-full rounded-full border border-transparent bg-muted/75 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary/40 focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </form>

        {/* Right: Quick actions & User Menu */}
        <div className="flex shrink-0 items-center justify-end gap-2">
          {isAuthenticated && (
            <>
              <Link
                href="/messages"
                aria-label={
                  totalUnreadMessages > 0
                    ? `Messages, ${totalUnreadMessages} unread`
                    : "Messages"
                }
                className="relative inline-flex size-9 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <MessageCircle className="size-[18px]" />
                {totalUnreadMessages > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground ring-2 ring-card">
                    {totalUnreadMessages > 9 ? "9+" : totalUnreadMessages}
                  </span>
                )}
              </Link>

              <Link
                href="/notifications"
                aria-label={
                  unreadNotificationsCount > 0
                    ? `Notifications, ${unreadNotificationsCount} unread`
                    : "Notifications"
                }
                className="relative inline-flex size-9 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Bell className="size-[18px]" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-card">
                    {unreadNotificationsCount > 9 ? "9+" : unreadNotificationsCount}
                  </span>
                )}
              </Link>

              <Link
                href="/bookmarks"
                aria-label="Bookmarks"
                className="inline-flex size-9 items-center justify-center rounded-xl bg-muted/60 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <Bookmark className="size-[18px]" />
              </Link>
            </>
          )}

          <ThemeToggle />

          {isAuthenticated && currentUser ? (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <button
                    type="button"
                    className="ml-1 inline-flex items-center gap-2.5 rounded-full py-1 pl-1 pr-2.5 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                }
              >
                <UserAvatar
                  src={currentUser.avatarUrl}
                  name={currentUser.name}
                  size="sm"
                />
                <span className="hidden max-w-[140px] items-center gap-1 text-sm font-semibold text-foreground lg:inline-flex">
                  <span className="truncate">{currentUser.name}</span>
                  <VerifiedBadge verified={currentUser.isVerified} size="xs" />
                </span>
                <ChevronDown className="size-4 text-muted-foreground" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52 rounded-xl p-1.5">
                <div className="px-2.5 py-2">
                  <p className="flex items-center gap-1 text-sm font-semibold text-foreground">
                    <span className="truncate">{currentUser.name}</span>
                    <VerifiedBadge verified={currentUser.isVerified} size="xs" />
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    @{currentUser.username}
                  </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => router.push(`/profile/${currentUser.username}`)}
                >
                  <UserIcon className="size-4" />
                  View Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/bookmarks")}>
                  <Bookmark className="size-4" />
                  Bookmarks
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => router.push("/settings")}>
                  <Settings className="size-4" />
                  Account Settings
                </DropdownMenuItem>
                {currentUser.isAdmin && (
                  <DropdownMenuItem
                    onClick={() => router.push("/admin/verifications")}
                  >
                    <BadgeCheck className="size-4 text-sky-500" />
                    Admin Verifications
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={signOut}>
                  <LogOut className="size-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="ml-1 flex items-center gap-2">
              <button
                type="button"
                onClick={() => openAuthModal("sign-in")}
                className={cn(
                  buttonVariants({ variant: "ghost", size: "sm" }),
                  "rounded-full px-4 font-medium"
                )}
              >
                <LogIn className="size-4" />
                Sign in
              </button>
              <button
                type="button"
                onClick={() => openAuthModal("sign-up")}
                className={cn(
                  buttonVariants({ variant: "default", size: "sm" }),
                  "rounded-full px-4 font-semibold shadow-sm shadow-primary/20"
                )}
              >
                Get Started
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
