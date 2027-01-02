"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgeCheck,
  Bell,
  Bookmark,
  Home,
  LogOut,
  Menu,
  MessageCircle,
  Plus,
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
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { formatCompactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function formatBadgeCount(count: number): string {
  return count > 15 ? "15+" : String(count);
}

export function MobileHeader() {
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);

  const {
    currentUser,
    isAuthenticated,
    unreadNotificationsCount,
    setComposerOpen,
    openAuthModal,
    signOut,
  } = useSocialStore();
  const { totalUnreadMessages } = useMessengerStore();

  // Signed-out mobile view: keep header minimal (logo + sign in only)
  if (!isAuthenticated || !currentUser) {
    return (
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-border/70 bg-card px-3.5 py-2.5 md:hidden">
        <Link href="/" aria-label="Socialize Home">
          <BrandMark />
        </Link>

        <div className="flex items-center gap-2">
          <Link
            href="/search"
            aria-label="Search"
            className="inline-flex size-9 items-center justify-center rounded-full bg-muted/85 text-foreground transition-colors hover:bg-muted active:scale-95"
          >
            <Search className="size-[18px]" />
          </Link>
          <button
            type="button"
            onClick={() => openAuthModal("sign-in")}
            className={cn(
              buttonVariants({ variant: "default", size: "sm" }),
              "h-9 rounded-full px-4 text-xs font-semibold"
            )}
          >
            Sign In
          </button>
        </div>
      </header>
    );
  }

  const navTabs = [
    {
      id: "home",
      label: "Home",
      href: "/",
      icon: Home,
      isActive: pathname === "/",
      badge: 0,
    },
    {
      id: "messages",
      label: "Messages",
      href: "/messages",
      icon: MessageCircle,
      isActive: pathname.startsWith("/messages"),
      badge: totalUnreadMessages,
    },
    {
      id: "notifications",
      label: "Notifications",
      href: "/notifications",
      icon: Bell,
      isActive: pathname.startsWith("/notifications"),
      badge: unreadNotificationsCount,
    },
    {
      id: "bookmarks",
      label: "Bookmarks",
      href: "/bookmarks",
      icon: Bookmark,
      isActive: pathname.startsWith("/bookmarks"),
      badge: 0,
    },
    {
      id: "profile",
      label: "Profile",
      href: `/profile/${currentUser.username}`,
      icon: UserIcon,
      isActive: pathname.startsWith("/profile"),
      badge: 0,
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border/75 bg-card md:hidden">
      {/* Row 1: Brand logo on left; Create (+), Search & Nav Collapse Menu on right */}
      <div className="flex items-center justify-between px-3.5 pt-2.5 pb-1.5">
        <Link href="/" aria-label="Socialize Home">
          <BrandMark className="[&>span:last-child]:text-[21px] [&>span:last-child]:font-extrabold [&>span:last-child]:text-primary" />
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setComposerOpen(true)}
            aria-label="Create new post"
            className="inline-flex size-9 items-center justify-center rounded-full bg-muted/85 text-foreground transition-transform hover:bg-muted active:scale-95"
          >
            <Plus className="size-[19px] stroke-[2.4]" />
          </button>

          <Link
            href="/search"
            aria-label="Search"
            className="inline-flex size-9 items-center justify-center rounded-full bg-muted/85 text-foreground transition-transform hover:bg-muted active:scale-95"
          >
            <Search className="size-[18px] stroke-[2.2]" />
          </Link>

          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetTrigger
              render={
                <button
                  type="button"
                  aria-label="Open menu"
                  className="inline-flex size-9 items-center justify-center rounded-full bg-muted/85 text-foreground transition-transform hover:bg-muted active:scale-95"
                />
              }
            >
              <Menu className="size-[19px] stroke-[2.2]" />
            </SheetTrigger>

            <SheetContent side="right" className="w-[82vw] max-w-[310px] p-0">
              <SheetHeader className="border-b border-border/70 px-5 py-4">
                <SheetTitle>
                  <BrandMark />
                </SheetTitle>
              </SheetHeader>

              <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
                <Link
                  href={`/profile/${currentUser.username}`}
                  onClick={() => setSheetOpen(false)}
                  className="rounded-2xl border border-border/80 bg-muted/40 p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      src={currentUser.avatarUrl}
                      name={currentUser.name}
                      size="md"
                      ring
                    />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-sm font-bold text-foreground">
                        <span className="truncate">{currentUser.name}</span>
                        <VerifiedBadge
                          verified={currentUser.isVerified}
                          size="xs"
                        />
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        @{currentUser.username}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-4 text-xs text-muted-foreground tabular-nums">
                    <span>
                      <strong className="text-foreground">
                        {formatCompactNumber(currentUser.followersCount)}
                      </strong>{" "}
                      Followers
                    </span>
                    <span>
                      <strong className="text-foreground">
                        {formatCompactNumber(currentUser.followingCount)}
                      </strong>{" "}
                      Following
                    </span>
                  </div>
                </Link>

                <nav className="flex flex-col gap-1">
                  {[
                    { label: "Home Feed", href: "/", icon: Home },
                    {
                      label: "Messages",
                      href: "/messages",
                      icon: MessageCircle,
                    },
                    { label: "Explore & Search", href: "/search", icon: Search },
                    {
                      label: "Notifications",
                      href: "/notifications",
                      icon: Bell,
                    },
                    {
                      label: "Bookmarks",
                      href: "/bookmarks",
                      icon: Bookmark,
                    },
                    {
                      label: "Profile",
                      href: `/profile/${currentUser.username}`,
                      icon: UserIcon,
                    },
                    {
                      label: "Account Settings",
                      href: "/settings",
                      icon: Settings,
                    },
                    ...(currentUser.isAdmin
                      ? [
                          {
                            label: "Admin Verifications",
                            href: "/admin/verifications",
                            icon: BadgeCheck,
                          },
                        ]
                      : []),
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        onClick={() => setSheetOpen(false)}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-foreground/85 hover:bg-muted"
                      >
                        <Icon className="size-[18px] text-muted-foreground" />
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>

                <div className="mt-auto flex items-center justify-between border-t border-border/70 pt-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      Theme
                    </span>
                    <ThemeToggle />
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      void signOut();
                      setSheetOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="size-3.5" />
                    Sign out
                  </button>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {/* Row 2: Top icon navigation bar with unread badges (shown only when logged in) */}
      <nav
        aria-label="Mobile navigation"
        className="grid grid-cols-5 items-center px-1"
      >
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-label={tab.label}
              aria-current={tab.isActive ? "page" : undefined}
              className={cn(
                "relative flex h-11 items-center justify-center transition-colors",
                tab.isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              <span className="relative inline-flex items-center justify-center">
                <Icon
                  className={cn(
                    "size-[22px]",
                    tab.isActive ? "stroke-[2.3]" : "stroke-[1.9]"
                  )}
                />
                {tab.badge > 0 && (
                  <span className="absolute -top-2 -right-3 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold leading-none tabular-nums text-white ring-2 ring-card">
                    {formatBadgeCount(tab.badge)}
                  </span>
                )}
              </span>

              {tab.isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-2.5 bottom-0 h-[2.5px] rounded-t-full bg-primary"
                />
              )}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
