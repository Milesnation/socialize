"use client";

import React, { useMemo } from "react";
import {
  createRealtimeClient,
  type RealtimeClient,
} from "@neon/realtime/client";
import { RealtimeProvider } from "@neon/realtime-react";
import { NeonRealtimeSync } from "@/components/providers/realtime-sync";

let browserClient: RealtimeClient | null = null;
let browserClientUrl: string | null = null;

function getBrowserRealtimeClient(url: string): RealtimeClient | null {
  try {
    if (!browserClient || browserClientUrl !== url) {
      browserClient?.close();
      browserClient = createRealtimeClient({ url });
      browserClientUrl = url;
    }
    return browserClient;
  } catch (err) {
    console.error("[RealtimeRuntime] Invalid realtime URL:", url, err);
    return null;
  }
}

export default function RealtimeRuntime({ url }: { url: string }) {
  const client = useMemo(() => getBrowserRealtimeClient(url), [url]);
  if (!client) return null;

  return (
    <RealtimeProvider client={client}>
      <NeonRealtimeSync />
    </RealtimeProvider>
  );
}
