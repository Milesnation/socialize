"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Home,
  MessageCircle,
  Plus,
  User as UserIcon,
} from "lucide-react";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { cn } from "@/lib/utils";

/**
 * iOS 26-inspired Liquid Glass Floating Tab Bar:
 * - Translucent refracting glass pill capsule with curved specular rim highlights
 * - GPU-composited spring-sliding Liquid Glass active lens indicator
 * - Detached floating Liquid Glass circular Compose (+) orb
 * - Full Light/Dark parity, WCAG contrast, and reduced-motion/transparency fallbacks
 */
export function MobileBottomNav() {
  const pathname = usePathname();
  const [pressedIndex, setPressedIndex] = useState<number | null>(null);

  const {
    currentUser,
    isAuthenticated,
    unreadNotificationsCount,
    setComposerOpen,
    requireAuth,
  } = useSocialStore();
  const { totalUnreadMessages } = useMessengerStore();

  const tabs = [
    {
      id: "home",
      label: "Home",
      href: "/",
      icon: Home,
      isActive: pathname === "/",
      badge: 0,
      protected: false,
    },
    {
      id: "messages",
      label: "Chat",
      href: "/messages",
      icon: MessageCircle,
      isActive: pathname.startsWith("/messages"),
      badge: isAuthenticated ? totalUnreadMessages : 0,
      protected: true,
    },
    {
      id: "notifications",
      label: "Alerts",
      href: "/notifications",
      icon: Bell,
      isActive: pathname.startsWith("/notifications"),
      badge: isAuthenticated ? unreadNotificationsCount : 0,
      protected: true,
    },
    {
      id: "profile",
      label: "Profile",
      href: currentUser ? `/profile/${currentUser.username}` : "/auth/sign-in",
      icon: UserIcon,
      isActive: pathname.startsWith("/profile"),
      badge: 0,
      protected: true,
    },
  ];

  const activeIndex = tabs.findIndex((t) => t.isActive);
  const hasActiveTab = activeIndex !== -1;

  return (
    <nav
      aria-label="Mobile navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 md:hidden"
    >
      <div className="mx-auto flex max-w-[368px] items-center justify-center gap-2.5">
        {/* Main iOS 26 Liquid Glass Tab Capsule */}
        <div className="liquid-glass-shell pointer-events-auto relative grid flex-1 grid-cols-4 items-center rounded-full p-1.5">
          {/* Top curved specular edge reflection */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-5 top-0 h-px rounded-full bg-gradient-to-r from-transparent via-white/95 to-transparent dark:via-white/35"
          />

          {/* Sliding Liquid Glass Lens Pill (GPU transform only) */}
          {hasActiveTab && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1.5 left-1.5 w-[calc((100%-0.75rem)/4)] transition-transform duration-400 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
              style={{
                transform: `translate3d(${activeIndex * 100}%, 0, 0) scale(${
                  pressedIndex === activeIndex ? 0.96 : 1
                })`,
              }}
            >
              <div className="liquid-glass-lens relative size-full rounded-full">
                {/* Inner top specular glint */}
                <span className="pointer-events-none absolute inset-x-3 top-0.5 h-px rounded-full bg-gradient-to-r from-transparent via-white to-transparent opacity-90 dark:opacity-45" />
              </div>
            </div>
          )}

          {tabs.map((tab, index) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.id}
                href={tab.href}
                aria-current={tab.isActive ? "page" : undefined}
                onPointerDown={() => setPressedIndex(index)}
                onPointerUp={() => setPressedIndex(null)}
                onPointerCancel={() => setPressedIndex(null)}
                onPointerLeave={() => setPressedIndex(null)}
                onClick={(e) => {
                  if (tab.protected && !isAuthenticated) {
                    e.preventDefault();
                    requireAuth(`open ${tab.label.toLowerCase()}`);
                  }
                }}
                className={cn(
                  "relative z-10 flex h-12 flex-col items-center justify-center gap-0.5 rounded-full select-none transition-transform duration-200 active:scale-95 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                  tab.isActive
                    ? "text-primary"
                    : "text-slate-700/80 hover:text-foreground dark:text-slate-300/80 dark:hover:text-white"
                )}
              >
                <span className="relative inline-flex items-center justify-center">
                  <Icon
                    className={cn(
                      "size-[19px] transition-transform duration-300 motion-reduce:transition-none",
                      tab.isActive && "scale-105 stroke-[2.3]"
                    )}
                  />
                  {tab.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[9px] font-bold tabular-nums text-white shadow-xs ring-1.5 ring-white/80 dark:ring-black">
                      {tab.badge > 9 ? "9+" : tab.badge}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    "text-[10px] leading-none tracking-tight transition-colors",
                    tab.isActive ? "font-bold" : "font-medium opacity-85"
                  )}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* Detached iOS 26 Floating Liquid Glass Compose (+) Orb */}
        <button
          type="button"
          onClick={() => {
            if (requireAuth("create a post")) setComposerOpen(true);
          }}
          aria-label="Create new post"
          className="liquid-glass-orb pointer-events-auto relative inline-flex size-[60px] shrink-0 items-center justify-center rounded-full text-white transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)] hover:scale-[1.03] active:scale-92 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-1 h-1.5 rounded-full bg-gradient-to-b from-white/55 to-transparent blur-[1px]"
          />
          <Plus className="size-6 stroke-[2.5] drop-shadow-xs" />
        </button>
      </div>
    </nav>
  );
}
