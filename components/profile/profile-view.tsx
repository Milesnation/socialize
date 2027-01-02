"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck,
  Bookmark,
  Calendar,
  FileText,
  Heart,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Settings,
} from "lucide-react";
import { UserAvatar } from "@/components/ui/user-avatar";
import { VerifiedBadge } from "@/components/ui/verified-badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { PostCard } from "@/components/posts/post-card";
import type { ConnectionsTab } from "@/components/profile/profile-connections-dialog";
import { useSocialStore } from "@/components/providers/social-store";
import { useMessengerStore } from "@/components/providers/messenger-store";
import { formatCompactNumber, formatJoinedDate } from "@/lib/format";
import { getOptimizedMediaUrl } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import type { PostDTO, UserProfile } from "@/lib/types";

const EditProfileDialog = dynamic(
  () =>
    import("@/components/profile/edit-profile-dialog").then(
      (m) => m.EditProfileDialog
    ),
  { ssr: false }
);

const ProfileConnectionsDialog = dynamic(
  () =>
    import("@/components/profile/profile-connections-dialog").then(
      (m) => m.ProfileConnectionsDialog
    ),
  { ssr: false }
);

type ProfileTab = "posts" | "likes" | "bookmarks";

interface ProfileViewProps {
  username: string;
  initialProfile: UserProfile | null;
  initialPosts: PostDTO[];
}

export function ProfileView({
  username,
  initialProfile,
  initialPosts,
}: ProfileViewProps) {
  const router = useRouter();
  const {
    loading,
    currentUser,
    posts,
    getUserByUsername,
    upsertUser,
    mergePosts,
    toggleFollow,
  } = useSocialStore();
  const { openConversationWithUser } = useMessengerStore();
  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
  const [editOpen, setEditOpen] = useState(false);
  const [connectionsModal, setConnectionsModal] = useState<{
    open: boolean;
    tab: ConnectionsTab;
  }>({ open: false, tab: "followers" });

  // Hydrate SSR profile & posts into store once
  useEffect(() => {
    if (initialProfile) {
      upsertUser(initialProfile);
    }
    if (initialPosts.length > 0) {
      mergePosts(initialPosts);
    }
  }, [initialPosts, initialProfile, mergePosts, upsertUser]);

  const storeProfile = getUserByUsername(username);
  const [fetchedProfileState, setFetchedProfileState] = useState<{
    username: string;
    user: UserProfile | null;
    notFound: boolean;
  } | null>(null);

  const normalizedKey = username.toLowerCase();
  const needsRemoteLookup = !initialProfile && !loading && !storeProfile;
  const resolvedRemote =
    fetchedProfileState && fetchedProfileState.username === normalizedKey
      ? fetchedProfileState
      : null;

  useEffect(() => {
    if (!needsRemoteLookup) return;
    if (resolvedRemote) return;
    let cancelled = false;
    const controller = new AbortController();

    async function loadProfile() {
      try {
        const res = await fetch(
          `/api/profiles/${encodeURIComponent(username)}`,
          {
            cache: "no-store",
            credentials: "same-origin",
            signal: controller.signal,
          }
        );
        if (cancelled) return;
        if (!res.ok) {
          setFetchedProfileState({
            username: normalizedKey,
            user: null,
            notFound: true,
          });
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          user?: UserProfile;
          posts?: PostDTO[];
        };
        if (cancelled) return;
        if (data.user) {
          upsertUser(data.user);
          if (Array.isArray(data.posts) && data.posts.length > 0) {
            mergePosts(data.posts);
          }
          setFetchedProfileState({
            username: normalizedKey,
            user: data.user,
            notFound: false,
          });
        } else {
          setFetchedProfileState({
            username: normalizedKey,
            user: null,
            notFound: true,
          });
        }
      } catch {
        if (cancelled) return;
        setFetchedProfileState({
          username: normalizedKey,
          user: null,
          notFound: true,
        });
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    mergePosts,
    needsRemoteLookup,
    normalizedKey,
    resolvedRemote,
    upsertUser,
    username,
  ]);

  const profile =
    storeProfile ?? initialProfile ?? resolvedRemote?.user ?? undefined;
  const isResolvingProfile =
    !profile && (loading || (needsRemoteLookup && !resolvedRemote));
  const isOwnProfile = Boolean(
    currentUser && profile && currentUser.id === profile.id
  );

  const userPosts = useMemo(() => {
    if (!profile) return [];
    const byId = new Map<string, PostDTO>();
    for (const p of initialPosts) byId.set(p.id, p);
    for (const p of posts) {
      if (
        p.authorId === profile.id ||
        (p.repostedBy && p.repostedBy.id === profile.id) ||
        (isOwnProfile && p.viewerHasReposted)
      ) {
        byId.set(p.id, p);
      }
    }
    return Array.from(byId.values()).sort(
      (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
    );
  }, [initialPosts, isOwnProfile, posts, profile]);

  const likedPosts = useMemo(() => {
    if (!profile) return [];
    if (isOwnProfile) return posts.filter((p) => p.viewerHasLiked);
    return posts.filter((p) => p.authorId !== profile.id).slice(0, 3);
  }, [isOwnProfile, posts, profile]);

  const bookmarkedPosts = useMemo(
    () => (isOwnProfile ? posts.filter((p) => p.viewerHasBookmarked) : []),
    [isOwnProfile, posts]
  );

  if (isResolvingProfile) {
    return <div className="surface-card h-96 animate-pulse" />;
  }

  if (!profile) {
    return (
      <div className="surface-card flex flex-col items-center px-6 py-16 text-center">
        <h1 className="text-lg font-bold text-foreground">User not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          No profile matches @{username}.
        </p>
        <Link
          href="/"
          className={cn(
            buttonVariants({ variant: "default", size: "sm" }),
            "mt-5 rounded-full px-5"
          )}
        >
          Back to Feed
        </Link>
      </div>
    );
  }

  const displayedPosts =
    activeTab === "posts"
      ? userPosts
      : activeTab === "likes"
      ? likedPosts
      : bookmarkedPosts;

  return (
    <div className="flex flex-col gap-4">
      {/* Rich Profile Card */}
      <section className="surface-card overflow-hidden">
        {/* Cover Banner */}
        <div className="relative h-36 w-full bg-gradient-to-r from-sky-200 via-blue-100 to-indigo-100 sm:h-44 dark:from-zinc-900 dark:via-neutral-950 dark:to-black">
          {profile.bannerUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={
                getOptimizedMediaUrl(profile.bannerUrl, 1200, 80) ??
                profile.bannerUrl
              }
              alt={`${profile.name}'s banner`}
              decoding="async"
              fetchPriority="high"
              className="size-full object-cover"
            />
          )}
        </div>

        {/* Profile Info Body */}
        <div className="px-4 pb-5 sm:px-6">
          <div className="flex items-end justify-between gap-3">
            <div className="relative -mt-12 sm:-mt-14">
              <UserAvatar
                src={profile.avatarUrl}
                name={profile.name}
                size="xl"
                className="ring-4 ring-card"
              />
            </div>

            <div className="flex items-center gap-2 pt-3">
              {isOwnProfile ? (
                <>
                  {!profile.isVerified && (
                    <Link
                      href="/settings?tab=verification"
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-9 rounded-full border-sky-500/35 px-3.5 font-semibold text-sky-600 hover:bg-sky-500/10 hover:text-sky-700 dark:text-sky-400"
                      )}
                    >
                      <BadgeCheck className="size-3.5" />
                      Get Verified
                    </Link>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setEditOpen(true)}
                    className="h-9 rounded-full px-4 font-semibold"
                  >
                    <Pencil className="size-3.5" />
                    Edit Profile
                  </Button>
                  <Link
                    href="/settings"
                    aria-label="Account settings"
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "icon-sm" }),
                      "size-9 rounded-full bg-muted/60"
                    )}
                  >
                    <Settings className="size-4" />
                  </Link>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      const convId = await openConversationWithUser(profile.id);
                      if (convId) router.push("/messages");
                    }}
                    className="h-9 rounded-full px-4 font-semibold"
                  >
                    <MessageCircle className="size-4" />
                    Message
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={profile.isFollowing ? "secondary" : "default"}
                    onClick={() => toggleFollow(profile.id)}
                    className={cn(
                      "h-9 rounded-full px-5 font-semibold",
                      !profile.isFollowing && "shadow-sm shadow-primary/20"
                    )}
                  >
                    {profile.isFollowing
                      ? "Following"
                      : profile.followsYou
                      ? "Follow back"
                      : "Follow"}
                  </Button>
                </>
              )}
            </div>
          </div>

          <div className="mt-3">
            <h1 className="flex items-center gap-1.5 text-xl font-extrabold tracking-tight text-foreground">
              <span>{profile.name}</span>
              <VerifiedBadge verified={profile.isVerified} size="lg" />
            </h1>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-muted-foreground">
                @{profile.username}
              </p>
              {!isOwnProfile && profile.followsYou && (
                <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                  Follows you
                </span>
              )}
            </div>

            {profile.bio && (
              <p className="mt-2.5 text-sm leading-relaxed text-foreground/95">
                {profile.bio}
              </p>
            )}

            {/* Metadata row */}
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
              {profile.location && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" />
                  {profile.location}
                </span>
              )}
              {profile.website && (
                <a
                  href={profile.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  <Link2 className="size-3.5" />
                  {profile.website.replace(/^https?:\/\//, "")}
                </a>
              )}
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3.5" />
                Joined {formatJoinedDate(profile.createdAt)}
              </span>
            </div>

            {/* Follower / Following / Posts Counts */}
            <div className="mt-4 flex items-center gap-5 border-t border-border/70 pt-3.5 text-sm">
              <button
                type="button"
                onClick={() =>
                  setConnectionsModal({ open: true, tab: "followers" })
                }
                className="cursor-pointer rounded-md text-left transition-colors hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <span className="font-bold text-foreground tabular-nums">
                  {formatCompactNumber(profile.followersCount)}
                </span>{" "}
                <span className="text-muted-foreground">Followers</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setConnectionsModal({ open: true, tab: "following" })
                }
                className="cursor-pointer rounded-md text-left transition-colors hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
              >
                <span className="font-bold text-foreground tabular-nums">
                  {formatCompactNumber(profile.followingCount)}
                </span>{" "}
                <span className="text-muted-foreground">Following</span>
              </button>
              <div>
                <span className="font-bold text-foreground tabular-nums">
                  {formatCompactNumber(profile.postsCount)}
                </span>{" "}
                <span className="text-muted-foreground">Posts</span>
              </div>
            </div>
          </div>
        </div>

        {/* Profile Tabs */}
        <div
          role="tablist"
          aria-label="Profile content"
          className="flex border-t border-border/70 px-2 sm:px-4"
        >
          {[
            {
              id: "posts" as const,
              label: "Posts",
              count: userPosts.length,
              icon: FileText,
            },
            {
              id: "likes" as const,
              label: "Likes",
              count: likedPosts.length,
              icon: Heart,
            },
            ...(isOwnProfile
              ? [
                  {
                    id: "bookmarks" as const,
                    label: "Bookmarks",
                    count: bookmarkedPosts.length,
                    icon: Bookmark,
                  },
                ]
              : []),
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex flex-1 items-center justify-center gap-1.5 py-3 text-sm font-semibold transition-colors",
                  active
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span>{tab.label}</span>
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                  {tab.count}
                </span>
                {active && (
                  <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary" />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Tab Feed */}
      {displayedPosts.length > 0 ? (
        <div className="flex flex-col gap-4">
          {displayedPosts.map((post, idx) => (
            <PostCard key={post.id} post={post} priority={idx < 2} />
          ))}
        </div>
      ) : (
        <div className="surface-card flex flex-col items-center px-6 py-14 text-center">
          <p className="text-sm font-bold text-foreground">Nothing here yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {activeTab === "posts"
              ? "Posts and reposts will appear here."
              : activeTab === "likes"
              ? "Liked posts will show up here."
              : "Posts you bookmark are saved privately here."}
          </p>
        </div>
      )}

      {isOwnProfile && editOpen && (
        <EditProfileDialog
          user={profile}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}

      {connectionsModal.open && (
        <ProfileConnectionsDialog
          key={`${profile.id}-${connectionsModal.tab}`}
          profile={profile}
          open={connectionsModal.open}
          initialTab={connectionsModal.tab}
          onOpenChange={(open) =>
            setConnectionsModal((prev) => ({ ...prev, open }))
          }
        />
      )}
    </div>
  );
}
