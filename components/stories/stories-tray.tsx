"use client";

import React, { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { CreateStoryDialog } from "@/components/stories/create-story-dialog";
import {
  StoryViewer,
  type StoryGroup,
} from "@/components/stories/story-viewer";
import { useSocialStore } from "@/components/providers/social-store";
import { cn } from "@/lib/utils";

export function StoriesTray() {
  const { currentUser, isAuthenticated, stories, nowMs, requireAuth } =
    useSocialStore();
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
      <section
        aria-label="24-hour stories"
        className="surface-card px-3.5 py-3"
      >
        <div className="flex items-start gap-3.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {/* Your Story Tile */}
          {isAuthenticated && currentUser && (
            <div className="flex w-[68px] shrink-0 flex-col items-center gap-1.5">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    if (ownGroupIndex >= 0) {
                      openGroup(ownGroupIndex);
                    } else {
                      setCreateOpen(true);
                    }
                  }}
                  aria-label={
                    ownGroupIndex >= 0
                      ? "View your story"
                      : "Create a 24-hour story"
                  }
                  className={cn(
                    "block rounded-full p-[2.5px] transition-transform active:scale-95",
                    ownGroupIndex >= 0
                      ? "bg-gradient-to-tr from-sky-500 via-indigo-500 to-fuchsia-500"
                      : "border border-dashed border-primary/55 bg-muted/40"
                  )}
                >
                  <div className="rounded-full bg-card p-[2px]">
                    <UserAvatar
                      src={currentUser.avatarUrl}
                      name={currentUser.name}
                      size="lg"
                      className="size-13"
                    />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (requireAuth("share a story")) {
                      setCreateOpen(true);
                    }
                  }}
                  aria-label="Add a new story"
                  title="Add to your story"
                  className="absolute -right-0.5 -bottom-0.5 inline-flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm ring-2 ring-card transition-transform hover:scale-105"
                >
                  <Plus className="size-3.5 stroke-[2.5]" />
                </button>
              </div>
              <span className="w-full truncate text-center text-[11px] font-medium text-foreground">
                Your Story
              </span>
            </div>
          )}

          {/* Other Creators' Active Stories */}
          {otherGroups.map(({ group, idx }) => (
            <button
              key={group.author.id}
              type="button"
              onClick={() => openGroup(idx)}
              className="group flex w-[68px] shrink-0 flex-col items-center gap-1.5 text-center"
            >
              <div
                className={cn(
                  "rounded-full p-[2.5px] transition-transform group-hover:scale-[1.03] group-active:scale-95",
                  group.hasUnseen
                    ? "bg-gradient-to-tr from-amber-400 via-rose-500 to-indigo-500"
                    : "bg-border"
                )}
              >
                <div className="rounded-full bg-card p-[2px]">
                  <UserAvatar
                    src={group.author.avatarUrl}
                    name={group.author.name}
                    size="lg"
                    className="size-13"
                  />
                </div>
              </div>
              <span
                className={cn(
                  "w-full truncate text-[11px]",
                  group.hasUnseen
                    ? "font-semibold text-foreground"
                    : "font-medium text-muted-foreground"
                )}
              >
                {group.author.name.split(" ")[0]}
              </span>
            </button>
          ))}

          {/* Helpful hint when signed-in user is the first to post a story */}
          {isAuthenticated && otherGroups.length === 0 && ownGroupIndex < 0 && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="flex flex-1 items-center gap-3 rounded-2xl border border-dashed border-border/80 bg-muted/30 px-4 py-3 text-left transition-colors hover:border-primary/40 hover:bg-muted/55"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground">
                  Share a 24-hour story
                </p>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  Post a framed photo or quick text update — disappears automatically after 24h.
                </p>
              </div>
            </button>
          )}
        </div>
      </section>

      <CreateStoryDialog open={createOpen} onOpenChange={setCreateOpen} />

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
