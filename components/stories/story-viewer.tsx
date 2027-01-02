"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Pause,
  Play,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { getStoryGradientClass } from "@/components/stories/story-gradients";
import { getOptimizedMediaUrl } from "@/lib/media-url";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { useNow } from "@/lib/hooks/use-now";
import { formatPostTimestamp } from "@/lib/format";
import type { StoryDTO } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface StoryGroup {
  author: StoryDTO["author"];
  stories: StoryDTO[];
  hasUnseen: boolean;
}

interface StoryViewerProps {
  groups: StoryGroup[];
  initialGroupIndex: number;
  initialStoryIndex: number;
  onClose: () => void;
}

const STORY_DURATION_MS = 5500;
const QUICK_REACTIONS = ["❤️", "🔥", "😂", "😮", "👏"];

function formatRemainingHours(expiresAtIso: string, nowMs: number): string {
  const diffMs = Math.max(0, Date.parse(expiresAtIso) - nowMs);
  const hours = Math.floor(diffMs / 3_600_000);
  if (hours >= 1) return `${hours}h left`;
  const mins = Math.max(1, Math.ceil(diffMs / 60_000));
  return `${mins}m left`;
}

export function StoryViewer({
  groups,
  initialGroupIndex,
  initialStoryIndex,
  onClose,
}: StoryViewerProps) {
  const { currentUser, markStoryViewed, deleteStory, requireAuth } =
    useSocialStore();
  const nowMs = useNow(60_000);
  const { openConversationWithUser, sendTextMessage } = useMessengerStore();

  const [groupIdx, setGroupIdx] = useState(initialGroupIndex);
  const [storyIdx, setStoryIdx] = useState(initialStoryIndex);
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);
  const [paused, setPaused] = useState(false);
  const [showViewers, setShowViewers] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);

  const safeGroupIdx = Math.min(groupIdx, Math.max(0, groups.length - 1));
  const activeGroup = groups[safeGroupIdx] ?? null;
  const safeStoryIdx = activeGroup
    ? Math.min(storyIdx, Math.max(0, activeGroup.stories.length - 1))
    : 0;
  const activeStory = activeGroup?.stories[safeStoryIdx] ?? null;

  const isOwnStory = Boolean(
    currentUser && activeStory && activeStory.authorId === currentUser.id
  );

  const goNext = useCallback(() => {
    if (!activeGroup) {
      onClose();
      return;
    }
    if (safeStoryIdx + 1 < activeGroup.stories.length) {
      progressRef.current = 0;
      setStoryIdx(safeStoryIdx + 1);
      setProgress(0);
      setShowViewers(false);
      return;
    }
    if (safeGroupIdx + 1 < groups.length) {
      const nextGroup = groups[safeGroupIdx + 1];
      const firstUnseen = nextGroup.stories.findIndex((s) => !s.viewerHasViewed);
      progressRef.current = 0;
      setGroupIdx(safeGroupIdx + 1);
      setStoryIdx(firstUnseen >= 0 ? firstUnseen : 0);
      setProgress(0);
      setShowViewers(false);
      return;
    }
    onClose();
  }, [activeGroup, groups, onClose, safeGroupIdx, safeStoryIdx]);

  const goPrev = useCallback(() => {
    if (!activeGroup) return;
    if (safeStoryIdx > 0) {
      progressRef.current = 0;
      setStoryIdx(safeStoryIdx - 1);
      setProgress(0);
      setShowViewers(false);
      return;
    }
    if (safeGroupIdx > 0) {
      const prevGroup = groups[safeGroupIdx - 1];
      progressRef.current = 0;
      setGroupIdx(safeGroupIdx - 1);
      setStoryIdx(Math.max(0, prevGroup.stories.length - 1));
      setProgress(0);
      setShowViewers(false);
    }
  }, [activeGroup, groups, safeGroupIdx, safeStoryIdx]);

  // Mark story viewed when shown
  useEffect(() => {
    if (activeStory && currentUser && !activeStory.viewerHasViewed) {
      void markStoryViewed(activeStory.id);
    }
  }, [activeStory, currentUser, markStoryViewed]);

  // Auto-advance timer (pure state updates, no side effects inside updaters)
  useEffect(() => {
    if (!activeStory || paused || showViewers || replyText.length > 0) return;

    const tickMs = 50;
    const step = (tickMs / STORY_DURATION_MS) * 100;
    const timer = setInterval(() => {
      const next = progressRef.current + step;
      if (next >= 100) {
        progressRef.current = 100;
        clearInterval(timer);
        setProgress(100);
        goNext();
        return;
      }
      progressRef.current = next;
      setProgress(next);
    }, tickMs);

    return () => clearInterval(timer);
  }, [activeStory, goNext, paused, replyText.length, showViewers]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        if (e.key === "Escape") onClose();
        return;
      }
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, onClose]);

  if (!activeGroup || !activeStory) {
    return null;
  }

  const sendStoryReply = async (text: string) => {
    if (!requireAuth("reply to stories") || !activeStory) return;
    const trimmed = text.trim();
    if (!trimmed || sendingReply) return;
    setSendingReply(true);
    try {
      const convId = await openConversationWithUser(activeStory.authorId);
      if (convId) {
        await sendTextMessage(convId, `Replied to your story: ${trimmed}`);
        setReplyText("");
        toast.success(`Reply sent to ${activeStory.author.name}`);
      }
    } finally {
      setSendingReply(false);
    }
  };

  const handleDelete = async () => {
    const id = activeStory.id;
    const remainingInGroup = activeGroup.stories.length - 1;
    await deleteStory(id);
    if (remainingInGroup <= 0 && groups.length <= 1) {
      onClose();
    } else if (safeStoryIdx >= remainingInGroup && remainingInGroup > 0) {
      setStoryIdx(remainingInGroup - 1);
      setProgress(0);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${activeGroup.author.name}'s story`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-0 backdrop-blur-md sm:p-6"
    >
      {/* Desktop Previous Group/Story Button */}
      {(safeGroupIdx > 0 || safeStoryIdx > 0) && (
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous story"
          className="hidden sm:inline-flex mr-4 size-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
        >
          <ChevronLeft className="size-5" />
        </button>
      )}

      {/* Main 9:16 Story Stage */}
      <div className="relative flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-zinc-950 text-white shadow-2xl sm:h-[min(90dvh,760px)] sm:rounded-3xl sm:border sm:border-white/15">
        {/* Background Media or Gradient */}
        {activeStory.mediaUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={
              getOptimizedMediaUrl(activeStory.mediaUrl, 1200, 82) ??
              activeStory.mediaUrl
            }
            alt={activeStory.caption || `${activeStory.author.name}'s story`}
            decoding="async"
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center px-8 text-center",
              getStoryGradientClass(activeStory.bgGradient)
            )}
          >
            <p className="max-w-full break-words text-2xl font-bold leading-snug text-white drop-shadow">
              {activeStory.caption}
            </p>
          </div>
        )}

        {/* Top Scrim */}
        <div className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/75 via-black/35 to-transparent" />

        {/* Tap Zones (Left = Prev, Right = Next; hold to pause) */}
        <div
          className="absolute inset-0 z-10 flex"
          onPointerDown={() => setPaused(true)}
          onPointerUp={() => setPaused(false)}
          onPointerCancel={() => setPaused(false)}
        >
          <button
            type="button"
            aria-label="Previous"
            onClick={goPrev}
            className="h-full w-1/3 cursor-pointer bg-transparent focus:outline-none"
          />
          <button
            type="button"
            aria-label="Next"
            onClick={goNext}
            className="h-full w-2/3 cursor-pointer bg-transparent focus:outline-none"
          />
        </div>

        {/* Top Progress Bars + Author Header */}
        <div className="relative z-20 px-3.5 pt-3.5">
          <div className="flex gap-1">
            {activeGroup.stories.map((st, idx) => (
              <div
                key={st.id}
                className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30"
              >
                <div
                  className="h-full bg-white transition-[width] duration-75 ease-linear"
                  style={{
                    width:
                      idx < safeStoryIdx
                        ? "100%"
                        : idx === safeStoryIdx
                        ? `${progress}%`
                        : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between gap-2">
            <Link
              href={`/profile/${activeStory.author.username}`}
              onClick={onClose}
              className="flex min-w-0 items-center gap-2.5"
            >
              <UserAvatar
                src={activeStory.author.avatarUrl}
                name={activeStory.author.name}
                size="sm"
                className="ring-2 ring-white/30"
              />
              <div className="min-w-0">
                <p className="flex items-center gap-1 text-sm font-bold leading-tight text-white drop-shadow-xs">
                  <span className="truncate">{activeStory.author.name}</span>
                  <VerifiedBadge
                    verified={activeStory.author.isVerified}
                    size="xs"
                  />
                </p>
                <p className="text-[11px] text-white/75">
                  {formatPostTimestamp(activeStory.createdAt, nowMs)} ·{" "}
                  {formatRemainingHours(activeStory.expiresAt, nowMs)}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-label={paused ? "Resume story" : "Pause story"}
                className="inline-flex size-8 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/65"
              >
                {paused ? (
                  <Play className="size-4" />
                ) : (
                  <Pause className="size-4" />
                )}
              </button>

              {isOwnStory && (
                <button
                  type="button"
                  onClick={() => void handleDelete()}
                  aria-label="Delete story"
                  title="Delete story"
                  className="inline-flex size-8 items-center justify-center rounded-full bg-black/40 text-white hover:bg-rose-600"
                >
                  <Trash2 className="size-4" />
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close story viewer"
                className="inline-flex size-8 items-center justify-center rounded-full bg-black/40 text-white hover:bg-black/65"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Caption & Action Bar */}
        <div className="relative z-20 mt-auto bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pt-12 pb-4">
          {activeStory.mediaUrl && activeStory.caption && (
            <p className="mb-3 text-center text-sm font-medium text-white drop-shadow">
              {activeStory.caption}
            </p>
          )}

          {isOwnStory ? (
            <button
              type="button"
              onClick={() => setShowViewers((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white/25"
            >
              <Eye className="size-4" />
              <span>
                Seen by {activeStory.viewsCount}{" "}
                {activeStory.viewsCount === 1 ? "person" : "people"}
              </span>
            </button>
          ) : (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center justify-center gap-2">
                {QUICK_REACTIONS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => void sendStoryReply(emoji)}
                    className="inline-flex size-9 items-center justify-center rounded-full bg-white/15 text-base backdrop-blur-md transition-transform hover:scale-110 hover:bg-white/25 active:scale-95"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendStoryReply(replyText);
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply to ${activeStory.author.name.split(" ")[0]}...`}
                  maxLength={400}
                  className="h-10 min-w-0 flex-1 rounded-full border border-white/25 bg-black/45 px-4 text-sm text-white placeholder:text-white/60 backdrop-blur-md focus:border-white/60 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!replyText.trim() || sendingReply}
                  aria-label="Send story reply"
                  className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground disabled:opacity-40"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Own Story Viewers Sheet */}
        {isOwnStory && showViewers && (
          <div className="absolute inset-x-0 bottom-0 z-30 max-h-[55%] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-zinc-950/95 p-4 backdrop-blur-xl">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-sm font-bold text-white">
                Story Views ({activeStory.viewsCount})
              </p>
              <button
                type="button"
                onClick={() => setShowViewers(false)}
                className="rounded-full p-1 text-white/70 hover:bg-white/10 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
            {activeStory.viewers && activeStory.viewers.length > 0 ? (
              <div className="flex flex-col gap-2">
                {activeStory.viewers.map((v) => (
                  <Link
                    key={v.id}
                    href={`/profile/${v.username}`}
                    onClick={onClose}
                    className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 hover:bg-white/10"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <UserAvatar src={v.avatarUrl} name={v.name} size="sm" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">
                          {v.name}
                        </p>
                        <p className="truncate text-xs text-white/60">
                          @{v.username}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] text-white/60">
                      {formatPostTimestamp(v.viewedAt, nowMs)}
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-xs text-white/60">
                No views yet. Stories stay visible for 24 hours.
              </p>
            )}
          </div>
        )}
      </div>

      {/* Desktop Next Group/Story Button */}
      {(safeGroupIdx + 1 < groups.length ||
        safeStoryIdx + 1 < activeGroup.stories.length) && (
        <button
          type="button"
          onClick={goNext}
          aria-label="Next story"
          className="hidden sm:inline-flex ml-4 size-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
        >
          <ChevronRight className="size-5" />
        </button>
      )}
    </div>
  );
}
