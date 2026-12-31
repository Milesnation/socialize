"use client";

import { useSyncExternalStore } from "react";
import { SSR_BASELINE_MS } from "@/lib/constants";

interface TickerBucket {
  now: number;
  listeners: Set<() => void>;
  timer: ReturnType<typeof setInterval> | null;
  initFrame: ReturnType<typeof setTimeout> | null;
}

const buckets = new Map<number, TickerBucket>();

function getBucket(intervalMs: number): TickerBucket {
  let bucket = buckets.get(intervalMs);
  if (!bucket) {
    bucket = {
      now: SSR_BASELINE_MS,
      listeners: new Set(),
      timer: null,
      initFrame: null,
    };
    buckets.set(intervalMs, bucket);
  }
  return bucket;
}

function subscribeToBucket(intervalMs: number, listener: () => void): () => void {
  const bucket = getBucket(intervalMs);
  bucket.listeners.add(listener);

  if (bucket.listeners.size === 1) {
    // Defer initial sync past hydration so SSR & first client paint match cleanly
    bucket.initFrame = setTimeout(() => {
      bucket.initFrame = null;
      bucket.now = Date.now();
      bucket.listeners.forEach((cb) => cb());
    }, 0);

    bucket.timer = setInterval(() => {
      bucket.now = Date.now();
      bucket.listeners.forEach((cb) => cb());
    }, intervalMs);
  }

  return () => {
    bucket.listeners.delete(listener);
    if (bucket.listeners.size === 0) {
      if (bucket.initFrame !== null) {
        clearTimeout(bucket.initFrame);
        bucket.initFrame = null;
      }
      if (bucket.timer !== null) {
        clearInterval(bucket.timer);
        bucket.timer = null;
      }
    }
  };
}

function getServerSnapshot(): number {
  return SSR_BASELINE_MS;
}

/**
 * Shared wall-clock hook backed by a single module-level interval per cadence.
 * Defaults to 60s (ideal for relative timestamps like "5m ago"); pass 1000 only
 * inside active countdown widgets (e.g. open edit dialog/menu).
 */
export function useNow(intervalMs = 60_000): number {
  return useSyncExternalStore(
    (cb) => subscribeToBucket(intervalMs, cb),
    () => getBucket(intervalMs).now,
    getServerSnapshot
  );
}
