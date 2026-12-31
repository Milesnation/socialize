"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useSocialStore } from "@/components/providers/social-store";

const LazyRealtimeRuntime = dynamic(
  () => import("@/components/providers/realtime-runtime"),
  { ssr: false }
);

/**
 * Defers loading @neon/realtime (~43 KB gz) until after hydration & idle
 * so initial paint and interaction are never blocked by realtime setup.
 */
export function RealtimeRoot({ children }: { children: React.ReactNode }) {
  const { realtimeUrl, isAuthenticated } = useSocialStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!realtimeUrl) return;
    if (isAuthenticated) {
      // Signed-in users get realtime quickly after first paint
      const id = window.setTimeout(() => setReady(true), 250);
      return () => window.clearTimeout(id);
    }
    // Anonymous visitors defer realtime until browser is idle
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => setReady(true), {
        timeout: 2500,
      });
      return () => window.cancelIdleCallback(id);
    }
    const id = window.setTimeout(() => setReady(true), 1200);
    return () => window.clearTimeout(id);
  }, [isAuthenticated, realtimeUrl]);

  return (
    <>
      {ready && realtimeUrl ? <LazyRealtimeRuntime url={realtimeUrl} /> : null}
      {children}
    </>
  );
}
