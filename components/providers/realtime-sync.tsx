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
import type { NotificationDTO, PostDTO, StoryDTO } from "@/lib/types";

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
  const { posts, upsertPost, patchPost, removePost, setRealtimeStatus } =
    useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });
  const postsRef = useRef(posts);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  useSubscriptionErrorRecovery("feed", status, error, onRecover);

  useEffect(() => {
    setRealtimeStatus(status);
  }, [setRealtimeStatus, status]);

  useEffect(() => {
    const pendingPostIds = new Set<string>();
    let flushTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const flushMissingPosts = async () => {
      flushTimer = null;
      const ids = Array.from(pendingPostIds);
      pendingPostIds.clear();
      if (ids.length === 0) return;

      // Fetch only the specific new posts (capped to 5 at a time)
      await Promise.all(
        ids.slice(0, 5).map(async (id) => {
          try {
            const res = await fetch(
              `/api/posts/${encodeURIComponent(id)}?includeComments=0`,
              { cache: "no-store", credentials: "same-origin" }
            );
            if (!res.ok || cancelled) return;
            const data = (await res.json()) as { post?: PostDTO };
            if (data.post && !cancelled) {
              upsertPost(data.post, { prepend: true });
            }
          } catch {
            // ignore transient network errors
          }
        })
      );
    };

    const unsubscribe = utils.onUpdate((update) => {
      if (update.type !== "changes") return;

      const existingIds = new Set(postsRef.current.map((p) => p.id));

      for (const ch of update.changes) {
        const row = (ch as { row?: Record<string, unknown>; key?: unknown }).row;
        const id =
          typeof row?.id === "string"
            ? row.id
            : typeof (ch as { key?: unknown }).key === "string"
            ? ((ch as { key?: string }).key as string)
            : null;
        if (!id) continue;

        if (ch.type === "remove") {
          removePost(id);
          continue;
        }

        if (ch.type === "upsert") {
          if (existingIds.has(id)) {
            patchPost(id, {
              content:
                typeof row?.content === "string" || row?.content === null
                  ? (row.content as string | null)
                  : undefined,
              editedAt:
                typeof row?.edited_at === "string"
                  ? row.edited_at
                  : row?.edited_at === null
                  ? null
                  : undefined,
            });
          } else {
            pendingPostIds.add(id);
          }
        }
      }

      if (pendingPostIds.size > 0 && !flushTimer) {
        flushTimer = setTimeout(() => {
          void flushMissingPosts();
        }, 400);
      }
    });

    return () => {
      cancelled = true;
      if (flushTimer) clearTimeout(flushTimer);
      unsubscribe();
    };
  }, [patchPost, removePost, upsertPost, utils]);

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
  const { stories, replaceStories, removeStory } = useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });
  const storiesRef = useRef(stories);

  useEffect(() => {
    storiesRef.current = stories;
  }, [stories]);

  useSubscriptionErrorRecovery("stories", status, error, onRecover);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const refreshStories = async () => {
      timer = null;
      try {
        const res = await fetch("/api/stories", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { stories?: StoryDTO[] };
        if (Array.isArray(data.stories) && !cancelled) {
          replaceStories(data.stories);
        }
      } catch {
        // ignore transient errors
      }
    };

    const unsubscribe = utils.onUpdate((update) => {
      if (update.type !== "changes") return;

      const knownIds = new Set(storiesRef.current.map((s) => s.id));
      let needsFetch = false;

      for (const ch of update.changes) {
        const row = (ch as { row?: { id?: string } }).row;
        const keyId =
          typeof row?.id === "string"
            ? row.id
            : typeof (ch as { key?: unknown }).key === "string"
            ? ((ch as { key?: string }).key as string)
            : null;
        if (ch.type === "remove" && keyId) {
          removeStory(keyId);
        } else if (ch.type === "upsert" && (!keyId || !knownIds.has(keyId))) {
          needsFetch = true;
        }
      }

      if (needsFetch && !timer) {
        timer = setTimeout(() => {
          void refreshStories();
        }, 600);
      }
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [removeStory, replaceStories, utils]);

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
  const { replaceNotifications, getUserById } = useSocialStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });
  const toastedNotificationIdsRef = useRef<Set<string>>(new Set());
  const getUserByIdRef = useRef(getUserById);

  useSubscriptionErrorRecovery("notifications", status, error, onRecover);

  useEffect(() => {
    getUserByIdRef.current = getUserById;
  }, [getUserById]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const refreshNotifications = async () => {
      timer = null;
      try {
        const res = await fetch("/api/notifications", {
          cache: "no-store",
          credentials: "same-origin",
        });
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          notifications?: NotificationDTO[];
        };
        if (Array.isArray(data.notifications) && !cancelled) {
          replaceNotifications(data.notifications);
        }
      } catch {
        // ignore transient errors
      }
    };

    const unsubscribe = utils.onUpdate((update) => {
      if (update.type !== "changes") return;

      let hasNonMessageChange = false;
      for (const ch of update.changes) {
        if (ch.type === "remove") {
          hasNonMessageChange = true;
          continue;
        }
        if (ch.type === "upsert") {
          const row = ch.row as {
            id?: string;
            type?: string;
            read?: boolean;
            actor_id?: string;
          };
          if (row.type === "MESSAGE") {
            if (
              !row.read &&
              row.id &&
              !toastedNotificationIdsRef.current.has(row.id) &&
              !pathname.startsWith("/messages")
            ) {
              toastedNotificationIdsRef.current.add(row.id);
              const sender = row.actor_id
                ? getUserByIdRef.current(row.actor_id)
                : undefined;
              toast.message(
                sender
                  ? `New message from ${sender.name}`
                  : "New direct message",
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
          } else {
            hasNonMessageChange = true;
          }
        }
      }

      if (hasNonMessageChange && !timer) {
        timer = setTimeout(() => {
          void refreshNotifications();
        }, 600);
      }
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [pathname, replaceNotifications, router, utils]);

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
  const { messages } = useSocialStore();
  const { activeConversationId, refreshConversationsAndMessages } =
    useMessengerStore();
  const { status, error, utils } = useLiveQuery(sealedQuery, { refreshQuery });

  const messagesRef = useRef(messages);
  const activeConvRef = useRef(activeConversationId);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);
  useEffect(() => {
    activeConvRef.current = activeConversationId;
  }, [activeConversationId]);

  useSubscriptionErrorRecovery("messages", status, error, onRecover);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let pendingConvId: string | undefined;

    const unsubscribe = utils.onUpdate((update) => {
      if (update.type !== "changes") return;

      const knownIds = new Set(messagesRef.current.map((m) => m.id));
      let hasNewChange = false;

      for (const ch of update.changes) {
        if (ch.type === "remove") {
          hasNewChange = true;
          continue;
        }
        if (ch.type === "upsert") {
          const row = ch.row as { id?: string; conversation_id?: string };
          if (!row?.id || !knownIds.has(row.id)) {
            hasNewChange = true;
            if (row?.conversation_id) {
              pendingConvId = row.conversation_id;
            }
          }
        }
      }

      if (hasNewChange && !timer) {
        timer = setTimeout(() => {
          timer = null;
          const targetConv = pendingConvId ?? activeConvRef.current ?? undefined;
          pendingConvId = undefined;
          void refreshConversationsAndMessages(targetConv);
        }, 350);
      }
    });

    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [refreshConversationsAndMessages, utils]);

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
