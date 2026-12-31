"use client";

import React, { Suspense } from "react";
import { usePathname } from "next/navigation";
import { DesktopHeader } from "@/components/layout/desktop-header";
import { LeftSidebar } from "@/components/layout/left-sidebar";
import { RightSidebar } from "@/components/layout/right-sidebar";
import { MobileHeader } from "@/components/layout/mobile-header";
import { AuthPromptDialog } from "@/components/layout/auth-prompt-dialog";
import { PostComposerDialog } from "@/components/posts/post-composer";
import { CallOverlay } from "@/components/messages/call-overlay";
import { PwaInstallPrompt } from "@/components/layout/pwa-install-prompt";
import { LiquidGlassFilterSVG } from "@/components/ui/liquid-glass-filter";
import { cn } from "@/lib/utils";

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isAuthPage = pathname.startsWith("/auth");
  const isMessagesPage = pathname.startsWith("/messages");

  if (isAuthPage) {
    return (
      <div className="min-h-dvh bg-background">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background mobile-sky-backdrop">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-primary-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>

      {/* Desktop Top Header */}
      <DesktopHeader />

      {/* Mobile Top Header */}
      <MobileHeader />

      {/* 3-Column Desktop Shell (widens cleanly for split-pane Messenger) */}
      <div className="mx-auto flex w-full max-w-[1320px] items-start gap-6 px-3.5 pt-3 pb-10 sm:px-5 md:pt-5 md:pb-12">
        <LeftSidebar />

        <main
          id="main-content"
          tabIndex={-1}
          className={cn(
            "min-w-0 flex-1 mx-auto w-full outline-none",
            isMessagesPage ? "max-w-[980px]" : "max-w-[680px]"
          )}
        >
          {children}
        </main>

        {!isMessagesPage && <RightSidebar />}
      </div>

      {/* Liquid Glass SVG filter for segmented controls */}
      <LiquidGlassFilterSVG />

      {/* Shared Modals, Global Call Overlay & First-Time PWA Install Prompt */}
      <PostComposerDialog />
      <AuthPromptDialog />
      <CallOverlay />
      <PwaInstallPrompt />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-background" />}>
      <AppShellInner>{children}</AppShellInner>
    </Suspense>
  );
}
