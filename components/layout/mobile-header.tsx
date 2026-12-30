"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bookmark,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageCircle,
  Search,
  Settings,
  User as UserIcon,
} from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserAvatar } from "@/components/ui/user-avatar";
import { buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { useSocialStore } from "@/components/providers/social-store";
import { formatCompactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

function getMobilePageTitle(pathname: string): string {
  if (pathname === "/") return "Home";
  if (pathname.startsWith("/messages")) return "Messages";
  if (pathname.startsWith("/search")) return "Explore";
  if (pathname.startsWith("/notifications")) return "Notifications";
  if (pathname.startsWith("/bookmarks")) return "Bookmarks";
  if (pathname.startsWith("/settings")) return "Settings";
  if (pathname.startsWith("/profile")) return "Profile";
  if (pathname.startsWith("/post")) return "Post";
  return "Socialize";
}

export function MobileHeader() {
  const pathname = usePathname();
  const [sheetOpen, setSheetOpen] = useState(false);
  const {
    currentUser,
    isAuthenticated,
    unreadNotificationsCount,
    signOut,
    requireAuth,
  } = useSocialStore();

  const pageTitle = getMobilePageTitle(pathname);

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between px-4 pt-3 pb-2.5 backdrop-blur-md md:hidden">
      {/* Left: Circular Menu Button + Page Title (inspired by mobile reference) */}
      <div className="flex items-center gap-3">
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger
            render={
              <button
                type="button"
                aria-label="Open navigation menu"
                className="inline-flex size-10 items-center justify-center rounded-full border border-border/60 bg-card/95 text-foreground shadow-xs transition-transform active:scale-95"
              />
            }
          >
            <Menu className="size-[18px]" />
          </SheetTrigger>
          <SheetContent side="left" className="w-[82vw] max-w-[310px] p-0">
            <SheetHeader className="border-b border-border/70 px-5 py-4">
              <SheetTitle>
                <BrandMark />
              </SheetTitle>
            </SheetHeader>

            <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-5">
              {isAuthenticated && currentUser ? (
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
                      <p className="truncate text-sm font-bold text-foreground">
                        {currentUser.name}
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
              ) : (
                <div className="rounded-2xl border border-border/80 bg-muted/40 p-4">
                  <p className="text-sm font-bold text-foreground">Welcome to Socialize</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Sign in to post photos, like, comment, and follow creators.
                  </p>
                  <div className="mt-3 flex flex-col gap-2">
                    <Link
                      href="/auth/sign-in"
                      onClick={() => setSheetOpen(false)}
                      className={cn(
                        buttonVariants({ variant: "default", size: "sm" }),
                        "w-full rounded-xl"
                      )}
                    >
                      <LogIn className="size-4" />
                      Sign In
                    </Link>
                    <Link
                      href="/auth/sign-up"
                      onClick={() => setSheetOpen(false)}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "w-full rounded-xl"
                      )}
                    >
                      Create Account
                    </Link>
                  </div>
                </div>
              )}

              <nav className="flex flex-col gap-1">
                {[
                  { label: "Home Feed", href: "/", icon: Home },
                  {
                    label: "Messages",
                    href: "/messages",
                    icon: MessageCircle,
                    protected: true,
                  },
                  { label: "Explore & Search", href: "/search", icon: Search },
                  {
                    label: "Notifications",
                    href: "/notifications",
                    icon: Bell,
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
                    href: currentUser
                      ? `/profile/${currentUser.username}`
                      : "/auth/sign-in",
                    icon: UserIcon,
                    protected: true,
                  },
                  {
                    label: "Account Settings",
                    href: "/settings",
                    icon: Settings,
                    protected: true,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      onClick={(e) => {
                        setSheetOpen(false);
                        if (item.protected && !isAuthenticated) {
                          e.preventDefault();
                          requireAuth(`view ${item.label.toLowerCase()}`);
                        }
                      }}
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

                {isAuthenticated && (
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      setSheetOpen(false);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10"
                  >
                    <LogOut className="size-3.5" />
                    Sign out
                  </button>
                )}
              </div>
            </div>
          </SheetContent>
        </Sheet>

        <h1 className="text-[20px] font-bold tracking-tight text-foreground">
          {pageTitle}
        </h1>
      </div>

      {/* Right: Notification Pill + Circular Search Button (signature mobile reference detail) */}
      <div className="flex items-center gap-2">
        <Link
          href="/notifications"
          onClick={(e) => {
            if (!isAuthenticated) {
              e.preventDefault();
              requireAuth("view notifications");
            }
          }}
          aria-label="Notifications"
          className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border/60 bg-card/95 px-3.5 text-sm font-semibold text-foreground shadow-xs transition-transform active:scale-95"
        >
          <Bell className="size-[17px]" />
          {isAuthenticated && unreadNotificationsCount > 0 && (
            <span className="tabular-nums">{unreadNotificationsCount}</span>
          )}
        </Link>

        <Link
          href="/search"
          aria-label="Search"
          className="inline-flex size-10 items-center justify-center rounded-full border border-border/60 bg-card/95 text-foreground shadow-xs transition-transform active:scale-95"
        >
          <Search className="size-[18px]" />
        </Link>
      </div>
    </header>
  );
}
