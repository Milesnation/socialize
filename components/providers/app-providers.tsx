"use client";

import React, { Suspense } from "react";
import { ThemeProvider } from "next-themes";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { RealtimeRoot } from "@/components/providers/realtime-root";
import { SocialStoreProvider } from "@/components/providers/social-store";
import { MessengerStoreProvider } from "@/components/providers/messenger-store";
import { NeonRealtimeSync } from "@/components/providers/realtime-sync";

export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <TooltipProvider delay={200}>
        <SocialStoreProvider>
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
