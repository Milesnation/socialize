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

function FeedSubscription({
  sealedQuery,
  refreshQuery,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
}) {
  const { refreshBootstrap, setRealtimeStatus } = useSocialStore();
  const { status, utils } = useLiveQuery(sealedQuery, { refreshQuery });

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

function NotificationSubscription({
  sealedQuery,
  refreshQuery,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { refreshBootstrap, users } = useSocialStore();
  const { utils } = useLiveQuery(sealedQuery, { refreshQuery });
  const toastedNotificationIdsRef = useRef<Set<string>>(new Set());
  const usersRef = useRef(users);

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

function ConversationSubscription({
  sealedQuery,
  refreshQuery,
}: {
  sealedQuery: SealedLiveQuery<Record<string, unknown>>;
  refreshQuery: () => Promise<SealedLiveQuery<Record<string, unknown>>>;
}) {
  const { refreshBootstrap } = useSocialStore();
  const { utils } = useLiveQuery(sealedQuery, { refreshQuery });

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
}: {
  sealedQuery: SealedLiveQuery<RealtimeCallSnapshotRow>;
  refreshQuery: () => Promise<SealedLiveQuery<RealtimeCallSnapshotRow>>;
}) {
  const { syncRealtimeCalls } = useMessengerStore();
  const { data } = useLiveQuery(sealedQuery, { refreshQuery });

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
}: {
  sealedQuery: SealedLiveQuery<RealtimeTypingSnapshotRow>;
  refreshQuery: () => Promise<SealedLiveQuery<RealtimeTypingSnapshotRow>>;
}) {
  const { syncRealtimeTyping } = useMessengerStore();
  const { data } = useLiveQuery(sealedQuery, { refreshQuery });

  useEffect(() => {
    if (data) {
      syncRealtimeTyping(data);
    }
  }, [data, syncRealtimeTyping]);

  return null;
}

export function NeonRealtimeSync() {
  const realtimeUrl = process.env.NEXT_PUBLIC_NEON_REALTIME_URL;
  const { currentUser } = useSocialStore();
  const currentUserId = currentUser?.id ?? null;
  const { activeConversationId } = useMessengerStore();

  const [feedSealed, setFeedSealed] = useState<SealedLiveQuery<
    Record<string, unknown>
  > | null>(null);
  const [notifSealed, setNotifSealed] = useState<SealedLiveQuery<
    Record<string, unknown>
  > | null>(null);
  const [callsSealed, setCallsSealed] =
    useState<SealedLiveQuery<RealtimeCallSnapshotRow> | null>(null);
  const [typingSealed, setTypingSealed] =
    useState<SealedLiveQuery<RealtimeTypingSnapshotRow> | null>(null);
  const [msgSealed, setMsgSealed] = useState<{
    conversationId: string;
    query: SealedLiveQuery<Record<string, unknown>>;
  } | null>(null);

  const fetchFeedSealed = useCallback(async () => {
    const res = await fetch("/api/realtime/feed", { method: "POST" });
    if (!res.ok) throw new Error(`Failed to seal feed (${res.status})`);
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

  const fetchMsgSealed = useCallback(async (conversationId: string) => {
    const res = await fetch("/api/realtime/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversationId }),
    });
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
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [fetchFeedSealed, realtimeUrl]);

  useEffect(() => {
    if (!realtimeUrl || !currentUserId) return;
    let cancelled = false;
    Promise.all([
      fetchNotifSealed().catch(() => null),
      fetchCallsSealed().catch(() => null),
      fetchTypingSealed().catch(() => null),
    ]).then(([notifQ, callsQ, typingQ]) => {
      if (cancelled) return;
      if (notifQ) setNotifSealed(notifQ);
      if (callsQ) setCallsSealed(callsQ);
      if (typingQ) setTypingSealed(typingQ);
    });
    return () => {
      cancelled = true;
    };
  }, [
    currentUserId,
    fetchCallsSealed,
    fetchNotifSealed,
    fetchTypingSealed,
    realtimeUrl,
  ]);

  useEffect(() => {
    if (!realtimeUrl || !currentUserId || !activeConversationId) return;
    let cancelled = false;
    fetchMsgSealed(activeConversationId)
      .then((q) => {
        if (!cancelled) {
          setMsgSealed({ conversationId: activeConversationId, query: q });
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [activeConversationId, currentUserId, fetchMsgSealed, realtimeUrl]);

  const refreshActiveConv = useCallback(
    () => fetchMsgSealed(activeConversationId!),
    [activeConversationId, fetchMsgSealed]
  );

  if (!realtimeUrl) return null;

  return (
    <>
      {feedSealed && (
        <FeedSubscription
          key={feedSealed.queryFingerprint}
          sealedQuery={feedSealed}
          refreshQuery={fetchFeedSealed}
        />
      )}
      {currentUser && notifSealed && (
        <NotificationSubscription
          key={notifSealed.queryFingerprint}
          sealedQuery={notifSealed}
          refreshQuery={fetchNotifSealed}
        />
      )}
      {currentUser && callsSealed && (
        <CallsSubscription
          key={callsSealed.queryFingerprint}
          sealedQuery={callsSealed}
          refreshQuery={fetchCallsSealed}
        />
      )}
      {currentUser && typingSealed && (
        <TypingSubscription
          key={typingSealed.queryFingerprint}
          sealedQuery={typingSealed}
          refreshQuery={fetchTypingSealed}
        />
      )}
      {currentUser &&
        activeConversationId &&
        msgSealed?.conversationId === activeConversationId && (
          <ConversationSubscription
            key={msgSealed.query.queryFingerprint}
            sealedQuery={msgSealed.query}
            refreshQuery={refreshActiveConv}
          />
        )}
    </>
  );
}
