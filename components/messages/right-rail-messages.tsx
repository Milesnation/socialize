"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Mic, Phone, Search, SquarePen, Video } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { cn } from "@/lib/utils";

export function RightRailMessages() {
  const router = useRouter();
  const { isAuthenticated } = useSocialStore();
  const {
    conversations,
    requestsCount,
    getLastMessageForConversation,
    setActiveConversationId,
    markConversationRead,
  } = useMessengerStore();

  const [tab, setTab] = useState<"primary" | "requests">("primary");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return conversations
      .filter((c) =>
        tab === "primary" ? c.status === "ACCEPTED" : c.status === "REQUEST"
      )
      .filter(
        (c) =>
          !q ||
          c.participant.name.toLowerCase().includes(q) ||
          c.participant.username.toLowerCase().includes(q)
      )
      .sort(
        (a, b) =>
          new Date(b.lastMessageAt).getTime() -
          new Date(a.lastMessageAt).getTime()
      );
  }, [conversations, search, tab]);

  if (!isAuthenticated) return null;

  const openChat = (convId: string) => {
    setActiveConversationId(convId);
    markConversationRead(convId);
    router.push("/messages");
  };

  return (
    <section aria-labelledby="right-messages-heading" className="surface-card p-4">
      <div className="flex items-center justify-between">
        <h2
          id="right-messages-heading"
          className="text-[15px] font-bold text-foreground"
        >
          Messages
        </h2>
        <Link
          href="/messages"
          aria-label="Open full messenger"
          className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <SquarePen className="size-4" />
        </Link>
      </div>

      {/* Quick chat search (inspired by design/website-ui.png) */}
      <div className="relative mt-3">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          id="right-rail-chat-search"
          name="chatSearch"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search messages"
          className="h-9 w-full rounded-xl bg-muted/70 pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>

      {/* Primary / Requests tabs */}
      <div className="mt-3 flex items-center justify-between border-b border-border/70">
        <button
          type="button"
          onClick={() => setTab("primary")}
          className={cn(
            "relative pb-2 text-xs font-semibold transition-colors",
            tab === "primary"
              ? "text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          Primary
          {tab === "primary" && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-foreground" />
          )}
        </button>

        <button
          type="button"
          onClick={() => setTab("requests")}
          className={cn(
            "relative pb-2 text-xs font-semibold transition-colors",
            tab === "requests"
              ? "text-primary"
              : "text-primary/85 hover:text-primary"
          )}
        >
          Requests({requestsCount})
          {tab === "requests" && (
            <span className="absolute inset-x-0 bottom-0 h-0.5 rounded-full bg-primary" />
          )}
        </button>
      </div>

      {/* Conversation list */}
      <div className="mt-2.5 flex flex-col gap-1">
        {filtered.length > 0 ? (
          filtered.slice(0, 5).map((conv) => {
            const last = getLastMessageForConversation(conv.id);
            let preview = "Start chatting...";
            if (conv.isTyping) {
              preview = "Typing...";
            } else if (last) {
              if (last.type === "VOICE") preview = "Voice note";
              else if (last.type === "IMAGE") preview = last.content || "Sent a photo";
              else if (last.type === "CALL_EVENT") {
                preview =
                  last.callType === "VIDEO" ? "Video call" : "Audio call";
              } else {
                preview = last.content ?? "";
              }
            }

            return (
              <button
                key={conv.id}
                type="button"
                onClick={() => openChat(conv.id)}
                className="group flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-muted/70"
              >
                <div className="relative shrink-0">
                  <UserAvatar
                    src={conv.participant.avatarUrl}
                    name={conv.participant.name}
                    size="sm"
                  />
                  {conv.isOnline && (
                    <span className="absolute right-0 bottom-0 size-2.5 rounded-full bg-emerald-500 ring-2 ring-card" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <p className="flex min-w-0 items-center gap-1 text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                      <span className="truncate">{conv.participant.name}</span>
                      <VerifiedBadge
                        verified={conv.participant.isVerified}
                        size="xs"
                      />
                    </p>
                    {conv.unreadCount > 0 && (
                      <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold tabular-nums text-primary-foreground">
                        {conv.unreadCount}
                      </span>
                    )}
                  </div>
                  <p
                    className={cn(
                      "flex items-center gap-1 truncate text-xs",
                      conv.isTyping
                        ? "font-semibold text-primary"
                        : conv.unreadCount > 0
                        ? "font-medium text-foreground"
                        : "text-muted-foreground"
                    )}
                  >
                    {!conv.isTyping && last?.type === "VOICE" && (
                      <Mic className="size-3 shrink-0 text-primary" />
                    )}
                    {!conv.isTyping &&
                      last?.type === "CALL_EVENT" &&
                      (last.callType === "VIDEO" ? (
                        <Video className="size-3 shrink-0 text-emerald-500" />
                      ) : (
                        <Phone className="size-3 shrink-0 text-emerald-500" />
                      ))}
                    <span className="truncate">{preview}</span>
                  </p>
                </div>
              </button>
            );
          })
        ) : (
          <p className="py-4 text-center text-xs text-muted-foreground">
            {tab === "requests" ? "No message requests" : "No conversations found"}
          </p>
        )}
      </div>

      <div className="mt-2 border-t border-border/70 pt-2.5">
        <Link
          href="/messages"
          className="block text-xs font-semibold text-primary hover:underline"
        >
          Open Messenger →
        </Link>
      </div>
    </section>
  );
}
