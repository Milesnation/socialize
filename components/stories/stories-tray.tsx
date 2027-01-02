"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Plus } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { getStoryGradientClass } from "@/components/stories/story-gradients";
import type { StoryGroup } from "@/components/stories/story-viewer";
import { useSocialStore } from "@/components/providers/social-store";
import { useNow } from "@/lib/hooks/use-now";
import { getOptimizedMediaUrl } from "@/lib/media-url";
import { cn } from "@/lib/utils";

const CreateStoryDialog = dynamic(
  () =>
    import("@/components/stories/create-story-dialog").then(
      (m) => m.CreateStoryDialog
    ),
  { ssr: false }
);

const StoryViewer = dynamic(
  () => import("@/components/stories/story-viewer").then((m) => m.StoryViewer),
  { ssr: false }
);

export function StoriesTray() {
  const { currentUser, isAuthenticated, stories, requireAuth } =
    useSocialStore();
  const nowMs = useNow(60_000);
  const [createOpen, setCreateOpen] = useState(false);
  const [viewerState, setViewerState] = useState<{
    groupIndex: number;
    storyIndex: number;
  } | null>(null);

  const activeStories = useMemo(
    () => stories.filter((s) => Date.parse(s.expiresAt) > nowMs),
    [nowMs, stories]
  );

  const storyGroups = useMemo<StoryGroup[]>(() => {
    const byAuthor = new Map<string, StoryGroup>();
    for (const story of activeStories) {
      const existing = byAuthor.get(story.authorId);
      if (existing) {
        existing.stories.push(story);
        if (!story.viewerHasViewed) existing.hasUnseen = true;
      } else {
        byAuthor.set(story.authorId, {
          author: story.author,
          stories: [story],
          hasUnseen: !story.viewerHasViewed,
        });
      }
    }

    const list = Array.from(byAuthor.values());
    list.sort((a, b) => {
      if (currentUser) {
        if (a.author.id === currentUser.id) return -1;
        if (b.author.id === currentUser.id) return 1;
      }
      if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
      const aLatest = Date.parse(a.stories[a.stories.length - 1].createdAt);
      const bLatest = Date.parse(b.stories[b.stories.length - 1].createdAt);
      return bLatest - aLatest;
    });
    return list;
  }, [activeStories, currentUser]);

  const ownGroupIndex = useMemo(
    () =>
      currentUser
        ? storyGroups.findIndex((g) => g.author.id === currentUser.id)
        : -1,
    [currentUser, storyGroups]
  );

  const ownGroup = ownGroupIndex >= 0 ? storyGroups[ownGroupIndex] : null;
  const ownLatestStory = ownGroup
    ? ownGroup.stories[ownGroup.stories.length - 1]
    : null;

  const otherGroups = useMemo(
    () =>
      storyGroups
        .map((group, idx) => ({ group, idx }))
        .filter(({ group }) => group.author.id !== currentUser?.id),
    [currentUser?.id, storyGroups]
  );

  if (!isAuthenticated && storyGroups.length === 0) {
    return null;
  }

  const openGroup = (groupIndex: number) => {
    const group = storyGroups[groupIndex];
    if (!group) return;
    const firstUnseen = group.stories.findIndex((s) => !s.viewerHasViewed);
    setViewerState({
      groupIndex,
      storyIndex: firstUnseen >= 0 ? firstUnseen : 0,
    });
  };

  return (
    <>
      <section aria-label="24-hour stories">
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold text-muted-foreground">
            Stories
          </h2>
          {isAuthenticated && (
            <button
              type="button"
              onClick={() => {
                if (requireAuth("share a story")) setCreateOpen(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <Plus className="size-3.5" />
              Add Story
            </button>
          )}
        </div>

        <div className="no-scrollbar flex items-stretch gap-2.5 overflow-x-auto pb-1">
          {/* First Card: Your Story */}
          {isAuthenticated && currentUser && (
            ownGroup && ownLatestStory ? (
              <div className="relative flex h-[122px] w-[96px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xs">
                {/* Clickable preview area opens your story */}
                <button
                  type="button"
                  onClick={() => openGroup(ownGroupIndex)}
                  aria-label="View your story"
                  className="absolute inset-0 z-0 text-left focus:outline-none"
                >
                  {ownLatestStory.mediaUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={
                        getOptimizedMediaUrl(ownLatestStory.mediaUrl, 256, 75) ??
                        ownLatestStory.mediaUrl
                      }
                      alt=""
                      aria-hidden="true"
                      loading="eager"
                      decoding="async"
                      className="size-full object-cover"
                    />
                  ) : (
                    <div
                      className={cn(
                        "flex size-full items-center justify-center px-2 text-center",
                        getStoryGradientClass(ownLatestStory.bgGradient)
                      )}
                    >
                      <span className="line-clamp-3 text-[10px] font-bold text-white/95">
                        {ownLatestStory.caption}
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-slate-950/15" />
                </button>

                <div className="pointer-events-none relative z-10 flex items-start justify-between p-2">
                  <div className="rounded-full bg-gradient-to-tr from-sky-500 via-indigo-500 to-fuchsia-500 p-[1.5px]">
                    <UserAvatar
                      src={currentUser.avatarUrl}
                      name={currentUser.name}
                      size="xs"
                      className="ring-1 ring-card"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCreateOpen(true);
                    }}
                    aria-label="Add another story"
                    title="Add to your story"
                    className="pointer-events-auto inline-flex size-6 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 active:scale-95"
                  >
                    <Plus className="size-3.5 stroke-[2.5]" />
                  </button>
                </div>

                <div className="pointer-events-none relative z-10 px-2 pb-2 text-left">
                  <p className="truncate text-[11px] font-bold text-white drop-shadow-xs">
                    Your Story
                  </p>
                  <p className="truncate text-[10px] text-white/80 tabular-nums">
                    {ownGroup.stories.length}{" "}
                    {ownGroup.stories.length === 1 ? "item" : "items"}
                  </p>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                aria-label="Create a 24-hour story"
                className="flex h-[122px] w-[96px] shrink-0 flex-col items-center justify-center rounded-2xl border border-border/70 bg-card/95 p-2.5 shadow-xs transition-transform active:scale-95"
              >
                <div className="relative">
                  <UserAvatar
                    src={currentUser.avatarUrl}
                    name={currentUser.name}
                    size="lg"
                  />
                  <span className="absolute -right-0.5 -bottom-0.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-card">
                    <Plus className="size-3.5 stroke-[2.5]" />
                  </span>
                </div>
                <span className="mt-2 truncate text-[11px] font-semibold text-foreground">
                  Your Story
                </span>
              </button>
            )
          )}

          {/* Other Creators' 24h Story Portrait Cards */}
          {otherGroups.map(({ group, idx }, pos) => {
            const latest = group.stories[group.stories.length - 1];
            return (
              <button
                key={group.author.id}
                type="button"
                onClick={() => openGroup(idx)}
                className="group relative flex h-[122px] w-[96px] shrink-0 flex-col justify-between overflow-hidden rounded-2xl border border-border/60 bg-card text-left shadow-xs transition-transform active:scale-95"
              >
                {latest.mediaUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={
                      getOptimizedMediaUrl(latest.mediaUrl, 256, 75) ??
                      latest.mediaUrl
                    }
                    alt=""
                    aria-hidden="true"
                    loading={pos < 4 ? "eager" : "lazy"}
                    decoding="async"
                    className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                ) : (
                  <div
                    className={cn(
                      "absolute inset-0 flex items-center justify-center px-2 text-center",
                      getStoryGradientClass(latest.bgGradient)
                    )}
                  >
                    <span className="line-clamp-3 text-[10px] font-bold text-white/95">
                      {latest.caption}
                    </span>
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-slate-950/15" />

                <div className="relative z-10 flex items-start justify-between p-2">
                  <div
                    className={cn(
                      "rounded-full p-[1.5px]",
                      group.hasUnseen
                        ? "bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-500"
                        : "bg-white/60"
                    )}
                  >
                    <UserAvatar
                      src={group.author.avatarUrl}
                      name={group.author.name}
                      size="xs"
                      className="ring-1 ring-slate-950/50"
                    />
                  </div>

                  {group.stories.length > 1 && (
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-black/50 px-1.5 text-[10px] font-bold text-white backdrop-blur-sm tabular-nums">
                      {group.stories.length}
                    </span>
                  )}
                </div>

                <div className="relative z-10 px-2 pb-2">
                  <p className="flex items-center gap-0.5 text-[11px] font-bold text-white drop-shadow-xs">
                    <span className="truncate">
                      {group.author.name.split(" ")[0]}
                    </span>
                    <VerifiedBadge verified={group.author.isVerified} size="xs" />
                  </p>
                  <p className="truncate text-[10px] text-white/80">
                    @{group.author.username}
                  </p>
                </div>
              </button>
            );
          })}

          {/* Subtle prompt card if no active stories yet */}
          {isAuthenticated && otherGroups.length === 0 && !ownGroup && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex h-[122px] min-w-[200px] flex-1 flex-col justify-center rounded-2xl border border-dashed border-border/80 bg-card/60 px-4 text-left transition-colors hover:border-primary/40 hover:bg-card"
            >
              <p className="text-xs font-semibold text-foreground">
                Share a 24-hour story
              </p>
              <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
                Frame a photo or post a quick update — vanishes automatically in 24h.
              </p>
            </button>
          )}
        </div>
      </section>

      {createOpen && (
        <CreateStoryDialog open={createOpen} onOpenChange={setCreateOpen} />
      )}

      {viewerState && storyGroups.length > 0 && (
        <StoryViewer
          groups={storyGroups}
          initialGroupIndex={viewerState.groupIndex}
          initialStoryIndex={viewerState.storyIndex}
          onClose={() => setViewerState(null)}
        />
      )}
    </>
  );
}
