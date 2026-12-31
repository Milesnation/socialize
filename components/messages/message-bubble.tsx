"use client";

import React, { useState } from "react";
import {
  CheckCheck,
  Phone,
  PhoneIncoming,
  PhoneMissed,
  SmilePlus,
  Video,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VoiceNotePlayer } from "@/components/messages/voice-note-player";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { useNow } from "@/lib/hooks/use-now";
import { QUICK_REACTION_EMOJIS } from "@/lib/constants";
import { formatPostTimestamp } from "@/lib/format";
import type { MessageDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

interface MessageBubbleProps {
  message: MessageDTO;
  peerName: string;
  peerAvatarUrl: string | null;
  canCall: boolean;
}

function formatCallDuration(sec?: number | null): string {
  if (!sec || sec <= 0) return "";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}

export function MessageBubble({
  message,
  peerName,
  peerAvatarUrl,
  canCall,
}: MessageBubbleProps) {
  const { currentUser } = useSocialStore();
  const nowMs = useNow(60_000);
  const { toggleMessageReaction, startCall } = useMessengerStore();
  const [pickerOpen, setPickerOpen] = useState(false);

  const isOwn = currentUser?.id === message.senderId;

  // Call Event Pill in timeline
  if (message.type === "CALL_EVENT") {
    const isMissed =
      message.callStatus === "MISSED" || message.callStatus === "DECLINED";
    const isVideo = message.callType === "VIDEO";
    const label = isMissed
      ? message.callStatus === "DECLINED"
        ? `Declined ${isVideo ? "video" : "audio"} call`
        : `Missed ${isVideo ? "video" : "audio"} call`
      : `${isVideo ? "Video" : "Audio"} call · ${formatCallDuration(
          message.callDurationSec
        )}`;

    return (
      <div className="my-2 flex justify-center">
        <div className="inline-flex flex-wrap items-center justify-center gap-x-2 gap-y-1 rounded-2xl border border-border/80 bg-muted/60 px-3.5 py-1.5 text-xs text-muted-foreground sm:rounded-full sm:px-4">
          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-foreground/85">
            {isMissed ? (
              <PhoneMissed className="size-3.5 text-rose-500" />
            ) : isVideo ? (
              <Video className="size-3.5 text-primary" />
            ) : (
              <PhoneIncoming className="size-3.5 text-emerald-500" />
            )}
            {label}
          </span>
          <span className="whitespace-nowrap">
            {formatPostTimestamp(message.createdAt, nowMs)}
          </span>
          {canCall && (
            <button
              type="button"
              onClick={() =>
                startCall(message.conversationId, isVideo ? "VIDEO" : "AUDIO")
              }
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-primary shadow-2xs hover:bg-accent"
            >
              {isVideo ? <Video className="size-3" /> : <Phone className="size-3" />}
              Call back
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "group relative flex items-end gap-2",
        isOwn ? "flex-row-reverse" : "flex-row"
      )}
    >
      {!isOwn && (
        <UserAvatar
          src={peerAvatarUrl}
          name={peerName}
          size="xs"
          className="mb-1"
        />
      )}

      <div
        className={cn(
          "relative flex max-w-[82%] flex-col sm:max-w-[70%]",
          isOwn ? "items-end" : "items-start"
        )}
      >
        {/* Bubble + Quick Reaction Trigger */}
        <div
          className={cn(
            "relative flex items-center gap-1.5",
            isOwn ? "flex-row-reverse" : "flex-row"
          )}
        >
          <div
            className={cn(
              "rounded-2xl px-3.5 py-2.5 text-sm shadow-2xs",
              isOwn
                ? "rounded-br-md bg-primary text-primary-foreground"
                : "rounded-bl-md border border-border/70 bg-muted/75 text-foreground"
            )}
          >
            {message.type === "IMAGE" && message.mediaUrl && (
              <div className="mb-2 overflow-hidden rounded-xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={message.mediaUrl}
                  alt={message.content || "Shared photo"}
                  className="max-h-64 w-full rounded-xl object-cover"
                  loading="lazy"
                />
              </div>
            )}

            {message.type === "VOICE" && (
              <VoiceNotePlayer
                audioUrl={message.mediaUrl}
                durationSec={message.audioDurationSec ?? 10}
                waveform={message.audioWaveform ?? []}
                isOwn={isOwn}
              />
            )}

            {message.content && (
              <p className="whitespace-pre-wrap break-words leading-relaxed">
                {message.content}
              </p>
            )}
          </div>

          {/* Floating Reaction Picker Trigger */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPickerOpen((o) => !o)}
              aria-label="Add reaction"
              className={cn(
                "inline-flex size-7 items-center justify-center rounded-full text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground",
                pickerOpen
                  ? "opacity-100 bg-muted"
                  : "opacity-0 group-hover:opacity-100 focus:opacity-100"
              )}
            >
              <SmilePlus className="size-4" />
            </button>

            {pickerOpen && (
              <div
                role="toolbar"
                aria-label="Quick reactions"
                className={cn(
                  "absolute bottom-8 z-20 flex items-center gap-0.5 rounded-full border border-border bg-popover p-1 shadow-lg",
                  isOwn ? "right-0" : "left-0"
                )}
              >
                {QUICK_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    aria-label={`React with ${emoji}`}
                    onClick={() => {
                      toggleMessageReaction(message.id, emoji);
                      setPickerOpen(false);
                    }}
                    className="inline-flex size-7 items-center justify-center rounded-full text-base transition-transform hover:scale-125 hover:bg-muted"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Rendered Reactions Row */}
        {message.reactions.length > 0 && (
          <div
            className={cn(
              "-mt-1.5 z-10 flex flex-wrap gap-1 px-2",
              isOwn ? "justify-end" : "justify-start"
            )}
          >
            {message.reactions.map((reaction) => {
              const viewerReacted = currentUser
                ? reaction.userIds.includes(currentUser.id)
                : false;
              return (
                <button
                  key={reaction.emoji}
                  type="button"
                  aria-pressed={viewerReacted}
                  aria-label={`${reaction.emoji} reaction, ${reaction.userIds.length} ${reaction.userIds.length === 1 ? "person" : "people"}`}
                  onClick={() => toggleMessageReaction(message.id, reaction.emoji)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold shadow-2xs transition-transform active:scale-95",
                    viewerReacted
                      ? "border-primary/40 bg-accent text-primary"
                      : "border-border bg-card text-foreground hover:bg-muted"
                  )}
                >
                  <span>{reaction.emoji}</span>
                  {reaction.userIds.length > 1 && (
                    <span className="tabular-nums">{reaction.userIds.length}</span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Timestamp & Read Status */}
        <div className="mt-1 flex items-center gap-1 px-1 text-[10px] text-muted-foreground/80">
          <span>{formatPostTimestamp(message.createdAt, nowMs)}</span>
          {isOwn && (
            <CheckCheck
              className={cn(
                "size-3",
                message.status === "read" ? "text-primary" : "text-muted-foreground"
              )}
            />
          )}
        </div>
      </div>
    </div>
  );
}
