"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { EyeOff, Lock, RefreshCw, Users } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { useSocialStore } from "@/components/providers/social-store";
import { formatCompactNumber } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { UserProfile } from "@/lib/types";

export type ConnectionsTab = "followers" | "following";

interface ConnectionsResponse {
  protected: boolean;
  message?: string;
  type: ConnectionsTab;
  totalCount: number;
  followersCount: number;
  followingCount: number;
  isOwner: boolean;
  isHiddenFromOthers: boolean;
  users: UserProfile[];
}

interface ProfileConnectionsDialogProps {
  profile: UserProfile;
  open: boolean;
  initialTab: ConnectionsTab;
  onOpenChange: (open: boolean) => void;
}

export function ProfileConnectionsDialog({
  profile,
  open,
  initialTab,
  onOpenChange,
}: ProfileConnectionsDialogProps) {
  const { currentUser, users: storeUsers, upsertUser, toggleFollow } =
    useSocialStore();
  const [activeTab, setActiveTab] = useState<ConnectionsTab>(initialTab);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [fetchState, setFetchState] = useState<{
    key: string;
    data: ConnectionsResponse | null;
    error: string | null;
  } | null>(null);

  const requestKey = `${profile.username}:${activeTab}:${shuffleSeed}`;
  const isLoading = open && (!fetchState || fetchState.key !== requestKey);
  const currentData =
    fetchState && fetchState.key === requestKey ? fetchState.data : null;
  const currentError =
    fetchState && fetchState.key === requestKey ? fetchState.error : null;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const controller = new AbortController();

    async function loadConnections() {
      try {
        const res = await fetch(
          `/api/profiles/${encodeURIComponent(
            profile.username
          )}/connections?type=${activeTab}&limit=10`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          }
        );
        if (cancelled) return;
        if (!res.ok) {
          const errJson = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(errJson.error || "Could not load connections.");
        }
        const json = (await res.json()) as ConnectionsResponse;
        if (cancelled) return;
        setFetchState({ key: requestKey, data: json, error: null });
      } catch (err: unknown) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Could not load connections.";
        setFetchState({ key: requestKey, data: null, error: message });
      }
    }

    void loadConnections();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [open, profile.username, activeTab, requestKey]);

  const storeUserMap = new Map(storeUsers.map((u) => [u.id, u]));
  const liveProfile = storeUserMap.get(profile.id);
  const followersCount =
    currentData?.followersCount ??
    liveProfile?.followersCount ??
    profile.followersCount;
  const followingCount =
    currentData?.followingCount ??
    liveProfile?.followingCount ??
    profile.followingCount;

  const handleToggleFollow = async (person: UserProfile) => {
    const livePerson = storeUserMap.get(person.id) ?? person;
    if (!storeUserMap.has(person.id)) {
      upsertUser(person);
    }
    const wasFollowing = Boolean(livePerson.isFollowing);
    const ok = await toggleFollow(person.id);
    if (!ok) return;

    const delta = wasFollowing ? -1 : 1;
    setFetchState((prev) => {
      if (!prev?.data) return prev;
      const nextFollowingCount = prev.data.isOwner
        ? Math.max(0, prev.data.followingCount + delta)
        : prev.data.followingCount;
      const nextFollowersCount =
        person.id === profile.id
          ? Math.max(0, prev.data.followersCount + delta)
          : prev.data.followersCount;
      const nextTotalCount =
        prev.data.type === "following" && prev.data.isOwner
          ? nextFollowingCount
          : prev.data.type === "followers" && person.id === profile.id
          ? nextFollowersCount
          : prev.data.totalCount;

      return {
        ...prev,
        data: {
          ...prev.data,
          followingCount: nextFollowingCount,
          followersCount: nextFollowersCount,
          totalCount: nextTotalCount,
          users: prev.data.users.map((u) =>
            u.id === person.id ? { ...u, isFollowing: !wasFollowing } : u
          ),
        },
      };
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] gap-0 overflow-hidden rounded-2xl p-0 sm:max-w-md">
        <DialogHeader className="border-b border-border/70 px-5 pt-5 pb-3">
          <DialogTitle className="text-base font-bold text-foreground">
            {profile.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            @{profile.username}
          </DialogDescription>
        </DialogHeader>

        {/* Followers / Following Tabs */}
        <div
          role="tablist"
          aria-label="Connections tabs"
          className="flex border-b border-border/70 bg-card px-2"
        >
          {[
            {
              id: "followers" as const,
              label: "Followers",
              count: followersCount,
            },
            {
              id: "following" as const,
              label: "Following",
              count: followingCount,
            },
          ].map((tabItem) => {
            const active = activeTab === tabItem.id;
            return (
              <button
                key={tabItem.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tabItem.id)}
                className={cn(
                  "relative flex flex-1 items-center justify-center gap-1.5 py-3 text-sm font-semibold outline-none transition-colors focus-visible:bg-muted/50",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{tabItem.label}</span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {formatCompactNumber(tabItem.count)}
                </span>
                {active && (
                  <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary" />
                )}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="max-h-[60vh] overflow-y-auto p-4">
          {isLoading ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 5 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-xl p-2"
                >
                  <div className="flex items-center gap-3">
                    <div className="size-10 animate-pulse rounded-full bg-muted" />
                    <div className="space-y-1.5">
                      <div className="h-3.5 w-28 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-20 animate-pulse rounded bg-muted/70" />
                    </div>
                  </div>
                  <div className="h-8 w-20 animate-pulse rounded-full bg-muted" />
                </div>
              ))}
            </div>
          ) : currentError ? (
            <div className="flex flex-col items-center px-4 py-10 text-center">
              <p className="text-sm font-semibold text-foreground">
                Something went wrong
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {currentError}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShuffleSeed((s) => s + 1)}
                className="mt-4 rounded-full"
              >
                Try again
              </Button>
            </div>
          ) : currentData?.protected ? (
            <div className="flex flex-col items-center px-4 py-12 text-center">
              <div className="flex size-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Lock className="size-6" />
              </div>
              <p className="mt-4 text-base font-bold text-foreground">
                {currentData.message || "User privacy protected"}
              </p>
              <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-muted-foreground">
                @{profile.username} has chosen to keep their{" "}
                {activeTab === "followers" ? "followers" : "following"} list
                private.
              </p>
            </div>
          ) : currentData && currentData.users.length === 0 ? (
            <div className="flex flex-col items-center px-4 py-12 text-center">
              <div className="flex size-11 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                <Users className="size-5" />
              </div>
              <p className="mt-3 text-sm font-bold text-foreground">
                {activeTab === "followers"
                  ? "No followers yet"
                  : "Not following anyone yet"}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {activeTab === "followers"
                  ? `People who follow @${profile.username} will appear here.`
                  : `Accounts @${profile.username} follows will appear here.`}
              </p>
            </div>
          ) : currentData ? (
            <div className="flex flex-col gap-2">
              {currentData.isOwner && currentData.isHiddenFromOthers && (
                <div className="mb-1 flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs text-foreground">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <EyeOff className="size-3.5 text-primary" />
                    Hidden from other users
                  </span>
                  <Link
                    href="/settings"
                    onClick={() => onOpenChange(false)}
                    className="font-semibold text-primary hover:underline"
                  >
                    Manage
                  </Link>
                </div>
              )}

              {currentData.totalCount > currentData.users.length && (
                <div className="mb-1 flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
                  <span>
                    Showing {currentData.users.length} random{" "}
                    {activeTab === "followers" ? "followers" : "following"} of{" "}
                    {formatCompactNumber(currentData.totalCount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShuffleSeed((s) => s + 1)}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                  >
                    <RefreshCw className="size-3" />
                    Shuffle
                  </button>
                </div>
              )}

              {currentData.users.map((person) => {
                const livePerson = storeUserMap.get(person.id) ?? person;
                const isSelf = currentUser?.id === person.id;
                return (
                  <div
                    key={person.id}
                    className="flex items-center justify-between gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-muted/50"
                  >
                    <Link
                      href={`/profile/${person.username}`}
                      onClick={() => {
                        if (!storeUserMap.has(person.id)) {
                          upsertUser(person);
                        }
                        onOpenChange(false);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-3"
                    >
                      <UserAvatar
                        src={livePerson.avatarUrl}
                        name={livePerson.name}
                        size="md"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {livePerson.name}
                          </p>
                          <VerifiedBadge
                            verified={livePerson.isVerified}
                            size="xs"
                          />
                          {!isSelf && livePerson.followsYou && (
                            <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                              Follows you
                            </span>
                          )}
                        </div>
                        <p className="truncate text-xs text-muted-foreground">
                          @{livePerson.username}
                        </p>
                        {livePerson.bio && (
                          <p className="mt-0.5 truncate text-xs text-foreground/80">
                            {livePerson.bio}
                          </p>
                        )}
                      </div>
                    </Link>

                    {!isSelf && (
                      <Button
                        type="button"
                        size="sm"
                        variant={
                          livePerson.isFollowing ? "secondary" : "default"
                        }
                        onClick={() => void handleToggleFollow(person)}
                        className="h-8 shrink-0 rounded-full px-3.5 text-xs font-semibold"
                      >
                        {livePerson.isFollowing
                          ? "Following"
                          : livePerson.followsYou
                          ? "Follow back"
                          : "Follow"}
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
