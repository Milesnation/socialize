"use client";

import React, { useSyncExternalStore } from "react";
import {
  createRealtimeClient,
  type RealtimeClient,
} from "@neon/realtime/client";
import { RealtimeProvider } from "@neon/realtime-react";
import { useSocialStore } from "@/components/providers/social-store";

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
    console.error("[RealtimeRoot] Invalid realtime URL:", url, err);
    return null;
  }
}

const subscribe = () => () => {};

export function RealtimeRoot({
  children,
  onReadyRender,
}: {
  children: React.ReactNode;
  onReadyRender?: React.ReactNode;
}) {
  const { realtimeUrl } = useSocialStore();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false
  );

  const client =
    mounted && realtimeUrl ? getBrowserRealtimeClient(realtimeUrl) : null;

  if (!client) {
    return <>{children}</>;
  }

  return (
    <RealtimeProvider client={client}>
      {onReadyRender}
      {children}
    </RealtimeProvider>
  );
}
