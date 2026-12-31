"use client";

import React, { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { BrandMark } from "@/components/layout/brand-mark";
import { clearBootstrapCache } from "@/lib/client-cache";

export default function AuthPopupCallbackPage() {
  useEffect(() => {
    clearBootstrapCache();

    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(
          { type: "socialize:google-auth-done" },
          window.location.origin
        );
      }
    } catch {
      // ignore cross-origin restrictions
    }

    try {
      if (typeof BroadcastChannel !== "undefined") {
        const channel = new BroadcastChannel("socialize-auth");
        channel.postMessage({ type: "socialize:google-auth-done" });
        channel.close();
      }
    } catch {
      // ignore
    }

    const timer = setTimeout(() => {
      if (window.opener) {
        window.close();
      } else {
        window.location.replace("/");
      }
    }, 250);

    return () => clearTimeout(timer);
  }, []);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center mobile-sky-backdrop">
      <div className="surface-card flex flex-col items-center gap-3 px-8 py-7 shadow-xl">
        <BrandMark />
        <div className="mt-1 flex items-center gap-2 text-sm font-semibold text-foreground">
          <Loader2 className="size-4 animate-spin text-primary" />
          <span>Signing you in to Socialize...</span>
        </div>
        <p className="text-xs text-muted-foreground">
          This window will close automatically.
        </p>
      </div>
    </div>
  );
}
