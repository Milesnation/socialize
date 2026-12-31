"use client";

import React, { Suspense, useEffect } from "react";
import { ThemeProvider, useTheme } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { RealtimeRoot } from "@/components/providers/realtime-root";
import {
  SocialStoreProvider,
  type InitialBootstrapData,
} from "@/components/providers/social-store";
import { MessengerStoreProvider } from "@/components/providers/messenger-store";
import { NeonRealtimeSync } from "@/components/providers/realtime-sync";

const THEME_COLORS = { light: "#f3f6fa", dark: "#000000" } as const;

/** Keeps the browser/PWA chrome color in sync with the active app theme. */
function ThemeColorSync() {
  const { resolvedTheme } = useTheme();
  useEffect(() => {
    const color =
      resolvedTheme === "dark" ? THEME_COLORS.dark : THEME_COLORS.light;
    document
      .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
      .forEach((meta) => meta.setAttribute("content", color));
  }, [resolvedTheme]);
  return null;
}

export function AppProviders({
  children,
  initialData,
}: {
  children: React.ReactNode;
  initialData?: InitialBootstrapData | null;
}) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="light"
      enableSystem
      disableTransitionOnChange
    >
      <ThemeColorSync />
      <TooltipProvider delay={200}>
        <SocialStoreProvider initialData={initialData}>
          <Suspense fallback={null}>
            <MessengerStoreProvider>
              <RealtimeRoot onReadyRender={<NeonRealtimeSync />}>
                {children}
              </RealtimeRoot>
            </MessengerStoreProvider>
          </Suspense>
          <Toaster position="bottom-right" richColors closeButton />
        </SocialStoreProvider>
      </TooltipProvider>
    </ThemeProvider>
  );
}
