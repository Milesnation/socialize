"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";
import { useSocialStore } from "@/components/providers/social-store";
import type {
  ActiveCallState,
  CallType,
  ConversationDTO,
  MessageDTO,
} from "@/lib/types";

function parseUtcMs(value: string | Date | null | undefined): number {
  if (!value) return 0;
  if (value instanceof Date) return value.getTime();
  const normalized =
    value.endsWith("Z") || /[+-]\d{2}:?\d{2}$/.test(value)
      ? value
      : `${value.replace(" ", "T")}Z`;
  const parsed = Date.parse(normalized);
  return Number.isNaN(parsed) ? 0 : parsed;
}

export interface RealtimeCallSnapshotRow {
  id: string;
  conversation_id: string;
  caller_id: string;
  callee_id: string;
  channel_name: string;
  type: string;
  status: string;
  started_at: string | Date;
  answered_at: string | Date | null;
  ended_at: string | Date | null;
  caller_name: string;
  caller_username: string;
  caller_avatar_url: string | null;
}

export interface RealtimeTypingSnapshotRow {
  conversation_id: string;
  user_id: string;
  typing_until: string | Date | null;
}

interface MessengerStoreValue {
  conversations: ConversationDTO[];
  messages: MessageDTO[];
  activeConversationId: string | null;
  setActiveConversationId: (id: string | null) => void;
  totalUnreadMessages: number;
  requestsCount: number;
  activeCall: ActiveCallState | null;
  getMessagesForConversation: (conversationId: string) => MessageDTO[];
  getLastMessageForConversation: (
    conversationId: string
  ) => MessageDTO | undefined;
  openConversationWithUser: (userId: string) => Promise<string | null>;
  markConversationRead: (conversationId: string) => void;
  acceptMessageRequest: (conversationId: string) => Promise<void>;
  declineMessageRequest: (conversationId: string) => Promise<void>;
  sendTextMessage: (
    conversationId: string,
    text: string,
    imageUrl?: string | null,
    imageKey?: string | null
  ) => Promise<void>;
  sendVoiceNote: (
    conversationId: string,
    durationSec: number,
    waveform: number[],
    audioUrl?: string | null,
    audioKey?: string | null
  ) => Promise<void>;
  toggleMessageReaction: (messageId: string, emoji: string) => Promise<void>;
  notifyTyping: (conversationId: string, isTyping: boolean) => void;
  syncRealtimeCalls: (rows: readonly RealtimeCallSnapshotRow[]) => void;
  syncRealtimeTyping: (rows: readonly RealtimeTypingSnapshotRow[]) => void;
  startCall: (conversationId: string, type: CallType) => Promise<void>;
  simulateIncomingCall: (conversationId: string, type: CallType) => void;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: () => Promise<void>;
  endActiveCall: () => Promise<void>;
  markCallConnected: () => void;
  toggleCallMic: () => void;
  toggleCallCamera: () => void;
  toggleCallSpeaker: () => void;
  setCallMinimized: (minimized: boolean) => void;
}

const MessengerStoreContext = createContext<MessengerStoreValue | null>(null);

export function MessengerStoreProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const {
    currentUser,
    conversations,
    setConversations,
    messages,
    setMessages,
    requireAuth,
    refreshBootstrap,
  } = useSocialStore();

  const [selectedConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);

  const lastTypingSentRef = useRef<{ convId: string; at: number } | null>(null);
  const typingExpiryTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const startingCallRef = useRef(false);
  const dismissedCallIdsRef = useRef<Set<string>>(new Set());
  const activeCallRef = useRef<ActiveCallState | null>(null);
  const callStatusByIdRef = useRef<Map<string, string>>(new Map());
  const hasInitialCallSnapshotRef = useRef(false);

  useEffect(() => {
    activeCallRef.current = activeCall;
  }, [activeCall]);

  const activeConversationId = useMemo(() => {
    if (
      selectedConversationId &&
      conversations.some((c) => c.id === selectedConversationId)
    ) {
      return selectedConversationId;
    }
    return conversations[0]?.id ?? null;
  }, [conversations, selectedConversationId]);

  useEffect(() => {
    const timers = typingExpiryTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const totalUnreadMessages = useMemo(() => {
    if (!currentUser) return 0;
    return conversations.reduce((sum, c) => sum + c.unreadCount, 0);
  }, [conversations, currentUser]);

  const requestsCount = useMemo(
    () => conversations.filter((c) => c.status === "REQUEST").length,
    [conversations]
  );

  const getMessagesForConversation = useCallback(
    (conversationId: string) =>
      messages
        .filter((m) => m.conversationId === conversationId)
        .sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        ),
    [messages]
  );

  const getLastMessageForConversation = useCallback(
    (conversationId: string) => {
      const list = messages.filter((m) => m.conversationId === conversationId);
      if (!list.length) return undefined;
      return list[list.length - 1];
    },
    [messages]
  );

  const markConversationRead = useCallback(
    (conversationId: string) => {
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId ? { ...c, unreadCount: 0 } : c
        )
      );
      void fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "mark_read", conversationId }),
      }).catch(() => undefined);
    },
    [setConversations]
  );

  const notifyTyping = useCallback((conversationId: string, isTyping: boolean) => {
    const now = Date.now();
    if (
      isTyping &&
      lastTypingSentRef.current &&
      lastTypingSentRef.current.convId === conversationId &&
      now - lastTypingSentRef.current.at < 2500
    ) {
      return;
    }
    lastTypingSentRef.current = isTyping ? { convId: conversationId, at: now } : null;

    void fetch("/api/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "typing", conversationId, isTyping }),
    }).catch(() => undefined);
  }, []);

  const syncRealtimeTyping = useCallback(
    (rows: readonly RealtimeTypingSnapshotRow[]) => {
      const now = Date.now();
      const typingMap = new Map<string, boolean>();

      for (const row of rows) {
        const untilMs = parseUtcMs(row.typing_until);
        const active = untilMs > now;
        typingMap.set(row.conversation_id, active);

        const existingTimer = typingExpiryTimersRef.current.get(
          row.conversation_id
        );
        if (existingTimer) clearTimeout(existingTimer);

        if (active) {
          const remaining = Math.max(500, untilMs - now + 200);
          const t = setTimeout(() => {
            setConversations((prev) =>
              prev.map((c) =>
                c.id === row.conversation_id ? { ...c, isTyping: false } : c
              )
            );
          }, remaining);
          typingExpiryTimersRef.current.set(row.conversation_id, t);
        }
      }

      setConversations((prev) =>
        prev.map((c) =>
          typingMap.has(c.id)
            ? { ...c, isTyping: typingMap.get(c.id) ?? false }
            : c
        )
      );
    },
    [setConversations]
  );

  const syncRealtimeCalls = useCallback(
    (rows: readonly RealtimeCallSnapshotRow[]) => {
      if (!currentUser) return;

      const isInitial = !hasInitialCallSnapshotRef.current;
      hasInitialCallSnapshotRef.current = true;

      let shouldRefreshBootstrap = false;
      for (const row of rows) {
        const prevStatus = callStatusByIdRef.current.get(row.id);
        if (
          !isInitial &&
          prevStatus !== row.status &&
          (row.status === "ENDED" ||
            row.status === "DECLINED" ||
            row.status === "MISSED")
        ) {
          shouldRefreshBootstrap = true;
        }
        callStatusByIdRef.current.set(row.id, row.status);
      }

      const current = activeCallRef.current;

      // 1. Check if our currently active/ringing call was updated remotely (answered or ended!)
      if (current && !current.callId.startsWith("call_sim_")) {
        const match = rows.find((r) => r.id === current.callId);
        if (match) {
          if (
            match.status === "ENDED" ||
            match.status === "DECLINED" ||
            match.status === "MISSED"
          ) {
            toast.info(
              match.status === "DECLINED"
                ? `${current.peer.name} declined the call`
                : match.status === "MISSED"
                ? "Missed call"
                : "Call ended"
            );
            setActiveCall(null);
            void refreshBootstrap();
            return;
          }
          if (match.status === "ACTIVE" && current.phase !== "active") {
            const answeredMs = parseUtcMs(match.answered_at);
            setActiveCall((prev) =>
              prev && prev.callId === current.callId
                ? {
                    ...prev,
                    phase: "active",
                    startedAtMs: answeredMs > 0 ? answeredMs : Date.now(),
                  }
                : prev
            );
          }
        }
        if (shouldRefreshBootstrap) {
          void refreshBootstrap();
        }
        return;
      }

      // 2. Otherwise check for any fresh incoming RINGING call addressed to currentUser
      const now = Date.now();
      const incoming = rows.find((r) => {
        if (r.callee_id !== currentUser.id) return false;
        if (r.status !== "RINGING") return false;
        if (dismissedCallIdsRef.current.has(r.id)) return false;
        const startedMs = parseUtcMs(r.started_at);
        return startedMs > 0 && now - startedMs < 120_000;
      });
      if (incoming && !current) {
        setActiveCall({
          callId: incoming.id,
          conversationId: incoming.conversation_id,
          channelName: incoming.channel_name,
          peer: {
            id: incoming.caller_id,
            username: incoming.caller_username,
            name: incoming.caller_name,
            avatarUrl: incoming.caller_avatar_url,
          },
          type: incoming.type === "VIDEO" ? "VIDEO" : "AUDIO",
          direction: "incoming",
          phase: "ringing",
          startedAtMs: null,
          micMuted: false,
          cameraOff: incoming.type !== "VIDEO",
          speakerMuted: false,
          minimized: false,
        });
      }

      if (shouldRefreshBootstrap) {
        void refreshBootstrap();
      }
    },
    [currentUser, refreshBootstrap]
  );

  const openConversationWithUser = useCallback(
    async (targetUserId: string): Promise<string | null> => {
      if (!requireAuth("send a direct message") || !currentUser) return null;
      if (targetUserId === currentUser.id) return null;

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "open", targetUserId }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        conversation?: ConversationDTO;
        error?: string;
      };
      if (!res.ok || !data.conversation) {
        toast.error(data.error || "Could not open conversation.");
        return null;
      }

      const conv = data.conversation;
      setConversations((prev) =>
        prev.some((c) => c.id === conv.id) ? prev : [conv, ...prev]
      );
      setActiveConversationId(conv.id);
      markConversationRead(conv.id);
      return conv.id;
    },
    [currentUser, markConversationRead, requireAuth, setConversations]
  );

  const acceptMessageRequest = useCallback(
    async (conversationId: string) => {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept", conversationId }),
      });
      if (!res.ok) {
        toast.error("Could not accept request.");
        return;
      }
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, status: "ACCEPTED", unreadCount: 0 }
            : c
        )
      );
      toast.success(
        "Message request accepted — audio & video calls are now unlocked."
      );
    },
    [setConversations]
  );

  const declineMessageRequest = useCallback(
    async (conversationId: string) => {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decline", conversationId }),
      });
      if (!res.ok) {
        toast.error("Could not decline request.");
        return;
      }
      setConversations((prev) => prev.filter((c) => c.id !== conversationId));
      setMessages((prev) =>
        prev.filter((m) => m.conversationId !== conversationId)
      );
      if (activeConversationId === conversationId) {
        setActiveConversationId(null);
      }
      toast.info("Message request removed.");
    },
    [activeConversationId, setConversations, setMessages]
  );

  const sendTextMessage = useCallback(
    async (
      conversationId: string,
      text: string,
      imageUrl?: string | null,
      imageKey?: string | null
    ) => {
      if (!requireAuth("send a message") || !currentUser) return;
      const trimmed = text.trim();
      if (!trimmed && !imageUrl) return;

      lastTypingSentRef.current = null;

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          conversationId,
          type: imageUrl ? "IMAGE" : "TEXT",
          content: trimmed || null,
          mediaUrl: imageUrl ?? null,
          mediaKey: imageKey ?? null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: MessageDTO;
        error?: string;
      };
      if (!res.ok || !data.message) {
        toast.error(data.error || "Could not send message.");
        return;
      }
      const created = data.message;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessageAt: created.createdAt, unreadCount: 0 }
            : c
        )
      );
    },
    [currentUser, requireAuth, setConversations, setMessages]
  );

  const sendVoiceNote = useCallback(
    async (
      conversationId: string,
      durationSec: number,
      waveform: number[],
      audioUrl?: string | null,
      audioKey?: string | null
    ) => {
      if (!requireAuth("send a voice note") || !currentUser) return;

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          conversationId,
          type: "VOICE",
          mediaUrl: audioUrl ?? null,
          mediaKey: audioKey ?? null,
          audioDurationSec: Math.max(1, Math.round(durationSec)),
          audioWaveform: waveform,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        message?: MessageDTO;
        error?: string;
      };
      if (!res.ok || !data.message) {
        toast.error(data.error || "Could not send voice note.");
        return;
      }
      const created = data.message;
      setMessages((prev) =>
        prev.some((m) => m.id === created.id) ? prev : [...prev, created]
      );
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? { ...c, lastMessageAt: created.createdAt, unreadCount: 0 }
            : c
        )
      );
      toast.success("Voice note sent!");
    },
    [currentUser, requireAuth, setConversations, setMessages]
  );

  const toggleMessageReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!requireAuth("react to messages") || !currentUser) return;

      setMessages((prev) =>
        prev.map((msg) => {
          if (msg.id !== messageId) return msg;
          const existing = msg.reactions.find((r) => r.emoji === emoji);
          if (!existing) {
            return {
              ...msg,
              reactions: [
                ...msg.reactions,
                { emoji, userIds: [currentUser.id] },
              ],
            };
          }
          const hasReacted = existing.userIds.includes(currentUser.id);
          const nextUserIds = hasReacted
            ? existing.userIds.filter((id) => id !== currentUser.id)
            : [...existing.userIds, currentUser.id];
          return {
            ...msg,
            reactions: nextUserIds.length
              ? msg.reactions.map((r) =>
                  r.emoji === emoji ? { ...r, userIds: nextUserIds } : r
                )
              : msg.reactions.filter((r) => r.emoji !== emoji),
          };
        })
      );

      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "react", messageId, emoji }),
      });
      if (!res.ok) {
        void refreshBootstrap();
      }
    },
    [currentUser, refreshBootstrap, requireAuth, setMessages]
  );

  const startCall = useCallback(
    async (conversationId: string, type: CallType) => {
      if (!requireAuth("start a call") || !currentUser) return;
      if (startingCallRef.current || activeCall) return;
      const conv = conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      if (conv.status !== "ACCEPTED") {
        toast.error("Accept this message request before starting a call.");
        return;
      }

      startingCallRef.current = true;
      try {
        const res = await fetch("/api/calls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ conversationId, type }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          call?: {
            id: string;
            conversationId: string;
            channelName: string;
            type: CallType;
            peer: {
              id: string;
              username: string;
              name: string;
              avatarUrl: string | null;
            };
          };
          agora?: {
            appId: string;
            channelName: string;
            token: string;
            uid: string;
          };
          error?: string;
        };

        if (!res.ok || !data.call || !data.agora) {
          toast.error(data.error || "Could not start Agora call.");
          return;
        }

        setActiveCall({
          callId: data.call.id,
          conversationId: data.call.conversationId,
          channelName: data.agora.channelName,
          agoraAppId: data.agora.appId,
          agoraToken: data.agora.token,
          agoraUid: data.agora.uid,
          peer: data.call.peer,
          type: data.call.type,
          direction: "outgoing",
          phase: "ringing",
          startedAtMs: null,
          micMuted: false,
          cameraOff: type === "AUDIO",
          speakerMuted: false,
          minimized: false,
        });
      } finally {
        startingCallRef.current = false;
      }
    },
    [activeCall, conversations, currentUser, requireAuth]
  );

  const simulateIncomingCall = useCallback(
    (conversationId: string, type: CallType) => {
      if (!currentUser) return;
      const conv = conversations.find((c) => c.id === conversationId);
      if (!conv) return;
      setActiveCall({
        callId: `call_sim_${Date.now()}`,
        conversationId,
        peer: {
          id: conv.participant.id,
          username: conv.participant.username,
          name: conv.participant.name,
          avatarUrl: conv.participant.avatarUrl,
        },
        type,
        direction: "incoming",
        phase: "ringing",
        startedAtMs: null,
        micMuted: false,
        cameraOff: type === "AUDIO",
        speakerMuted: false,
        minimized: false,
      });
    },
    [conversations, currentUser]
  );

  const acceptIncomingCall = useCallback(async () => {
    if (!activeCall) return;
    if (activeCall.callId.startsWith("call_sim_")) {
      setActiveCall((prev) =>
        prev ? { ...prev, phase: "active", startedAtMs: Date.now() } : null
      );
      return;
    }

    const res = await fetch(`/api/calls/${activeCall.callId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "accept" }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      agora?: {
        appId: string;
        channelName: string;
        token: string;
        uid: string;
      };
      error?: string;
    };

    if (!res.ok || !data.agora) {
      toast.error(data.error || "Call is no longer available.");
      setActiveCall(null);
      return;
    }

    setActiveCall((prev) =>
      prev
        ? {
            ...prev,
            phase: "active",
            startedAtMs: Date.now(),
            channelName: data.agora!.channelName,
            agoraAppId: data.agora!.appId,
            agoraToken: data.agora!.token,
            agoraUid: data.agora!.uid,
          }
        : null
    );
  }, [activeCall]);

  const declineIncomingCall = useCallback(async () => {
    if (!activeCall) return;
    const call = activeCall;
    dismissedCallIdsRef.current.add(call.callId);
    setActiveCall(null);

    if (!call.callId.startsWith("call_sim_")) {
      await fetch(`/api/calls/${call.callId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "decline" }),
      }).catch(() => undefined);
      await refreshBootstrap();
    }
    toast.info(`Declined ${call.type.toLowerCase()} call from ${call.peer.name}`);
  }, [activeCall, refreshBootstrap]);

  const endActiveCall = useCallback(async () => {
    if (!activeCall) return;
    const call = activeCall;
    dismissedCallIdsRef.current.add(call.callId);
    setActiveCall(null);

    if (!call.callId.startsWith("call_sim_")) {
      await fetch(`/api/calls/${call.callId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "end" }),
      }).catch(() => undefined);
      await refreshBootstrap();
    }
    toast.info(`${call.type === "VIDEO" ? "Video" : "Audio"} call ended`);
  }, [activeCall, refreshBootstrap]);

  const markCallConnected = useCallback(() => {
    setActiveCall((prev) =>
      prev && prev.phase !== "active"
        ? { ...prev, phase: "active", startedAtMs: prev.startedAtMs ?? Date.now() }
        : prev
    );
  }, []);

  const toggleCallMic = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, micMuted: !prev.micMuted } : null
    );
  }, []);

  const toggleCallCamera = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, cameraOff: !prev.cameraOff } : null
    );
  }, []);

  const toggleCallSpeaker = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, speakerMuted: !prev.speakerMuted } : null
    );
  }, []);

  const setCallMinimized = useCallback((minimized: boolean) => {
    setActiveCall((prev) => (prev ? { ...prev, minimized } : null));
  }, []);

  const value: MessengerStoreValue = {
    conversations,
    messages,
    activeConversationId,
    setActiveConversationId,
    totalUnreadMessages,
    requestsCount,
    activeCall,
    getMessagesForConversation,
    getLastMessageForConversation,
    openConversationWithUser,
    markConversationRead,
    acceptMessageRequest,
    declineMessageRequest,
    sendTextMessage,
    sendVoiceNote,
    toggleMessageReaction,
    notifyTyping,
    syncRealtimeCalls,
    syncRealtimeTyping,
    startCall,
    simulateIncomingCall,
    acceptIncomingCall,
    declineIncomingCall,
    endActiveCall,
    markCallConnected,
    toggleCallMic,
    toggleCallCamera,
    toggleCallSpeaker,
    setCallMinimized,
  };

  return (
    <MessengerStoreContext.Provider value={value}>
      {children}
    </MessengerStoreContext.Provider>
  );
}

export function useMessengerStore(): MessengerStoreValue {
  const ctx = useContext(MessengerStoreContext);
  if (!ctx) {
    throw new Error(
      "useMessengerStore must be used inside MessengerStoreProvider"
    );
  }
  return ctx;
}
