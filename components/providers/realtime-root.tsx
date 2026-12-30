"use client";

import React, { useSyncExternalStore } from "react";
import {
  createRealtimeClient,
  type RealtimeClient,
} from "@neon/realtime/client";
import { RealtimeProvider } from "@neon/realtime-react";

let browserClient: RealtimeClient | null = null;

function getBrowserRealtimeClient(url: string): RealtimeClient {
  if (!browserClient) {
    browserClient = createRealtimeClient({ url });
  }
  return browserClient;
}

const subscribe = () => () => {};

export function RealtimeRoot({
  children,
  onReadyRender,
}: {
  children: React.ReactNode;
  onReadyRender?: React.ReactNode;
}) {
  const realtimeUrl = process.env.NEXT_PUBLIC_NEON_REALTIME_URL;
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
