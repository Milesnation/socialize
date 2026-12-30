"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import type { SealedLiveQuery } from "@neon/realtime/client";
import { useLiveQuery } from "@neon/realtime-react";
import { useSocialStore } from "@/components/providers/social-store";
import {
  useMessengerStore,
  type RealtimeCallSnapshotRow,
  type RealtimeTypingSnapshotRow,
} from "@/components/providers/messenger-store";

function useSubscriptionErrorRecovery(
  name: string,
  status: string,
  error: unknown,
  onRecover: () => void
) {
  const recoveredRef = useRef(false);

  useEffect(() => {
    if (status === "live") {
      recoveredRef.current = false;
      return;
    }
    if (status !== "error" || recoveredRef.current) return;
    recoveredRef.current = true;
    console.error(`[NeonRealtime:${name}] subscription error:`, error);
    const timer = setTimeout(() => {
      onRecover();
    }, 3000);
    return () => clearTimeout(timer);
  }, [error, name, onRecover, status]);
}

function FeedSubscription({
  sealedQuery,
  refreshQuery,
  onRecover,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
  onRecover: () => void;
}) {
  const { refreshBootstrap, setRealtimeStatus } = useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });

  useSubscriptionErrorRecovery("feed", status, error, onRecover);

  useEffect(() => {
    setRealtimeStatus(status);
  }, [setRealtimeStatus, status]);

  useEffect(() => {
    return utils.onUpdate((update) => {
      if (update.type === "changes") {
        void refreshBootstrap();
      }
    });
  }, [refreshBootstrap, utils]);

  return null;
}

function StoriesSubscription({
  sealedQuery,
  refreshQuery,
  onRecover,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
  onRecover: () => void;
}) {
  const { refreshBootstrap } = useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });

  useSubscriptionErrorRecovery("stories", status, error, onRecover);

  useEffect(() => {
    return utils.onUpdate((update) => {
      if (update.type === "changes") {
        void refreshBootstrap();
      }
    });
  }, [refreshBootstrap, utils]);

  return null;
}

function NotificationSubscription({
  sealedQuery,
  refreshQuery,
  onRecover,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
  onRecover: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { refreshBootstrap, users } = useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });
  const toastedNotificationIdsRef = useRef<Set<string>>(new Set());
  const usersRef = useRef(users);

  useSubscriptionErrorRecovery("notifications", status, error, onRecover);

  useEffect(() => {
    usersRef.current = users;
  }, [users]);

  useEffect(() => {
    return utils.onUpdate((update) => {
      if (update.type === "changes") {
        void refreshBootstrap();
        const newMessageChange = update.changes.find((ch) => {
          if (ch.type !== "upsert") return false;
          const row = ch.row as {
            id?: string;
            type?: string;
            read?: boolean;
            actor_id?: string;
          };
          if (row.type !== "MESSAGE" || row.read || !row.id) return false;
          if (toastedNotificationIdsRef.current.has(row.id)) return false;
          toastedNotificationIdsRef.current.add(row.id);
          return true;
        });
        if (
          newMessageChange &&
          newMessageChange.type === "upsert" &&
          !pathname.startsWith("/messages")
        ) {
          const row = newMessageChange.row as { actor_id?: string };
          const sender = usersRef.current.find((u) => u.id === row.actor_id);
          toast.message(
            sender ? `New message from ${sender.name}` : "New direct message",
            {
              description: sender
                ? `@${sender.username} sent you a message.`
                : "You just received a real-time message.",
              action: {
                label: "Open Chat",
                onClick: () => router.push("/messages"),
              },
            }
          );
        }
      }
    });
  }, [pathname, refreshBootstrap, router, utils]);

  return null;
}

function MessagesSubscription({
  sealedQuery,
  refreshQuery,
  onRecover,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
  onRecover: () => void;
}) {
  const { refreshBootstrap } = useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });

  useSubscriptionErrorRecovery("messages", status, error, onRecover);

  useEffect(() => {
    return utils.onUpdate((update) => {
      if (update.type === "changes") {
        void refreshBootstrap();
      }
    });
  }, [refreshBootstrap, utils]);

  return null;
}

function CallsSubscription({
  sealedQuery,
  refreshQuery,
  onRecover,
}: {
  sealedQuery: SealedLiveQuery<RealtimeCallSnapshotRow>;
  refreshQuery: () => Promise<SealedLiveQuery<RealtimeCallSnapshotRow>>;
  onRecover: () => void;
}) {
  const { syncRealtimeCalls } = useMessengerStore();
  const { data, status, error } = useLiveQuery(sealedQuery, { refreshQuery });

  useSubscriptionErrorRecovery("calls", status, error, onRecover);

  useEffect(() => {
    if (data) {
      syncRealtimeCalls(data);
    }
  }, [data, syncRealtimeCalls]);

  return null;
}

function TypingSubscription({
  sealedQuery,
  refreshQuery,
  onRecover,
}: {
  sealedQuery: SealedLiveQuery<RealtimeTypingSnapshotRow>;
  refreshQuery: () => Promise<SealedLiveQuery<RealtimeTypingSnapshotRow>>;
  onRecover: () => void;
}) {
  const { syncRealtimeTyping } = useMessengerStore();
  const { data, status, error } = useLiveQuery(sealedQuery, { refreshQuery });

  useSubscriptionErrorRecovery("typing", status, error, onRecover);

  useEffect(() => {
    if (data) {
      syncRealtimeTyping(data);
    }
  }, [data, syncRealtimeTyping]);

  return null;
}

export function NeonRealtimeSync() {
  const { currentUser, realtimeUrl } = useSocialStore();
  const currentUserId = currentUser?.id ?? null;

  const [feedAttempt, setFeedAttempt] = useState(0);
  const [storiesAttempt, setStoriesAttempt] = useState(0);
  const [notifAttempt, setNotifAttempt] = useState(0);
  const [callsAttempt, setCallsAttempt] = useState(0);
  const [typingAttempt, setTypingAttempt] = useState(0);
  const [msgAttempt, setMsgAttempt] = useState(0);

  const [feedSealed, setFeedSealed] = useState<SealedLiveQuery<
    Record<string, unknown>
  > | null>(null);
  const [storiesSealed, setStoriesSealed] = useState<SealedLiveQuery<
    Record<string, unknown>
  > | null>(null);
  const [notifSealed, setNotifSealed] = useState<SealedLiveQuery<
    Record<string, unknown>
  > | null>(null);
  const [callsSealed, setCallsSealed] =
    useState<SealedLiveQuery<RealtimeCallSnapshotRow> | null>(null);
  const [typingSealed, setTypingSealed] =
    useState<SealedLiveQuery<RealtimeTypingSnapshotRow> | null>(null);
  const [msgSealed, setMsgSealed] = useState<SealedLiveQuery<
    Record<string, unknown>
  > | null>(null);

  const recoverFeed = useCallback(() => setFeedAttempt((n) => n + 1), []);
  const recoverStories = useCallback(() => setStoriesAttempt((n) => n + 1), []);
  const recoverNotif = useCallback(() => setNotifAttempt((n) => n + 1), []);
  const recoverCalls = useCallback(() => setCallsAttempt((n) => n + 1), []);
  const recoverTyping = useCallback(() => setTypingAttempt((n) => n + 1), []);
  const recoverMsg = useCallback(() => setMsgAttempt((n) => n + 1), []);

  const fetchFeedSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/feed", { method: "POST" });
    if (!res.ok) throw new Error(`Failed to seal feed (${res.status})`);
    return (await res.json()) as SealedLiveQuery<Record<string, unknown>>;
  }, []);

  const fetchStoriesSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/stories", { method: "POST" });
    if (!res.ok) throw new Error(`Failed to seal stories (${res.status})`);
    return (await res.json()) as SealedLiveQuery<Record<string, unknown>>;
  }, []);

  const fetchNotifSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/notifications", { method: "POST" });
    if (res.status === 401) throw new Error("Signed out");
    if (!res.ok) throw new Error(`Failed to seal notifications (${res.status})`);
    return (await res.json()) as SealedLiveQuery<Record<string, unknown>>;
  }, []);

  const fetchCallsSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/calls", { method: "POST" });
    if (res.status === 401) throw new Error("Signed out");
    if (!res.ok) throw new Error(`Failed to seal calls (${res.status})`);
    return (await res.json()) as SealedLiveQuery<RealtimeCallSnapshotRow>;
  }, []);

  const fetchTypingSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/typing", { method: "POST" });
    if (res.status === 401) throw new Error("Signed out");
    if (!res.ok) throw new Error(`Failed to seal typing (${res.status})`);
    return (await res.json()) as SealedLiveQuery<RealtimeTypingSnapshotRow>;
  }, []);

  const fetchMsgSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    if (res.status === 401) throw new Error("Signed out");
    if (!res.ok) throw new Error(`Failed to seal messages (${res.status})`);
    return (await res.json()) as SealedLiveQuery<Record<string, unknown>>;
  }, []);

  useEffect(() => {
    if (!realtimeUrl) return;
    let cancelled = false;
    fetchFeedSealed()
      .then((q) => {
        if (!cancelled) setFeedSealed(q);
      })
      .catch((err) => console.error("[NeonRealtime] seal feed failed:", err));
    return () => {
      cancelled = true;
    };
  }, [fetchFeedSealed, feedAttempt, realtimeUrl]);

  useEffect(() => {
    if (!realtimeUrl) return;
    let cancelled = false;
    fetchStoriesSealed()
      .then((q) => {
        if (!cancelled) setStoriesSealed(q);
      })
      .catch((err) =>
        console.error("[NeonRealtime] seal stories failed:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [fetchStoriesSealed, realtimeUrl, storiesAttempt]);

  useEffect(() => {
    if (!realtimeUrl || !currentUserId) return;
    let cancelled = false;
    fetchNotifSealed()
      .then((q) => {
        if (!cancelled) setNotifSealed(q);
      })
      .catch((err) =>
        console.error("[NeonRealtime] seal notifications failed:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [currentUserId, fetchNotifSealed, notifAttempt, realtimeUrl]);

  useEffect(() => {
    if (!realtimeUrl) return;
    let cancelled = false;
    fetchStoriesSealed()
      .then((q) => {
        if (!cancelled) setStoriesSealed(q);
      })
      .catch((err) =>
        console.error("[NeonRealtime] seal stories failed:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [fetchStoriesSealed, realtimeUrl, storiesAttempt]);

  useEffect(() => {
    if (!realtimeUrl || !currentUserId) return;
    let cancelled = false;
    fetchCallsSealed()
      .then((q) => {
        if (!cancelled) setCallsSealed(q);
      })
      .catch((err) => console.error("[NeonRealtime] seal calls failed:", err));
    return () => {
      cancelled = true;
    };
  }, [callsAttempt, currentUserId, fetchCallsSealed, realtimeUrl]);

  useEffect(() => {
    if (!realtimeUrl) return;
    let cancelled = false;
    fetchStoriesSealed()
      .then((q) => {
        if (!cancelled) setStoriesSealed(q);
      })
      .catch((err) =>
        console.error("[NeonRealtime] seal stories failed:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [fetchStoriesSealed, realtimeUrl, storiesAttempt]);

  useEffect(() => {
    if (!realtimeUrl || !currentUserId) return;
    let cancelled = false;
    fetchTypingSealed()
      .then((q) => {
        if (!cancelled) setTypingSealed(q);
      })
      .catch((err) => console.error("[NeonRealtime] seal typing failed:", err));
    return () => {
      cancelled = true;
    };
  }, [currentUserId, fetchTypingSealed, realtimeUrl, typingAttempt]);

  useEffect(() => {
    if (!realtimeUrl) return;
    let cancelled = false;
    fetchStoriesSealed()
      .then((q) => {
        if (!cancelled) setStoriesSealed(q);
      })
      .catch((err) =>
        console.error("[NeonRealtime] seal stories failed:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [fetchStoriesSealed, realtimeUrl, storiesAttempt]);

  useEffect(() => {
    if (!realtimeUrl || !currentUserId) return;
    let cancelled = false;
    fetchMsgSealed()
      .then((q) => {
        if (!cancelled) setMsgSealed(q);
      })
      .catch((err) =>
        console.error("[NeonRealtime] seal messages failed:", err)
      );
    return () => {
      cancelled = true;
    };
  }, [currentUserId, fetchMsgSealed, msgAttempt, realtimeUrl]);

  if (!realtimeUrl) return null;

  return (
    <>
      {feedSealed && (
        <FeedSubscription
          key={`feed-${feedAttempt}-${feedSealed.queryFingerprint}`}
          sealedQuery={feedSealed}
          refreshQuery={fetchFeedSealed}
          onRecover={recoverFeed}
        />
      )}
      {storiesSealed && (
        <StoriesSubscription
          key={`stories-${storiesAttempt}-${storiesSealed.queryFingerprint}`}
          sealedQuery={storiesSealed}
          refreshQuery={fetchStoriesSealed}
          onRecover={recoverStories}
        />
      )}
      {currentUser && notifSealed && (
        <NotificationSubscription
          key={`notif-${notifAttempt}-${notifSealed.queryFingerprint}`}
          sealedQuery={notifSealed}
          refreshQuery={fetchNotifSealed}
          onRecover={recoverNotif}
        />
      )}
      {currentUser && callsSealed && (
        <CallsSubscription
          key={`calls-${callsAttempt}-${callsSealed.queryFingerprint}`}
          sealedQuery={callsSealed}
          refreshQuery={fetchCallsSealed}
          onRecover={recoverCalls}
        />
      )}
      {currentUser && typingSealed && (
        <TypingSubscription
          key={`typing-${typingAttempt}-${typingSealed.queryFingerprint}`}
          sealedQuery={typingSealed}
          refreshQuery={fetchTypingSealed}
          onRecover={recoverTyping}
        />
      )}
      {currentUser && msgSealed && (
        <MessagesSubscription
          key={`msg-${msgAttempt}-${msgSealed.queryFingerprint}`}
          sealedQuery={msgSealed}
          refreshQuery={fetchMsgSealed}
          onRecover={recoverMsg}
        />
      )}
    </>
  );
}
