import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { isAdminUser } from "@/lib/auth/admin";
import { prisma } from "@/lib/prisma";
import { resolveStoredMediaUrl } from "@/lib/storage";
import {
  loadActiveStories,
  loadPostsPage,
  loadUserConversations,
  loadUserNotifications,
} from "@/lib/queries/entities";
import type {
  CommentDTO,
  ConversationDTO,
  MessageDTO,
  NotificationDTO,
  PostDTO,
  StoryDTO,
  UserProfile,
} from "@/lib/types";

function resolveRealtimeUrl(): string | null {
  const candidates = [
    process.env.NEON_REALTIME_URL,
    process.env.NEXT_PUBLIC_NEON_REALTIME_URL,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("$")) continue;
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.protocol === "https:" ||
        parsed.protocol === "http:" ||
        parsed.protocol === "wss:" ||
        parsed.protocol === "ws:"
      ) {
        return trimmed;
      }
    } catch {
      // ignore invalid URL strings
    }
  }
  return null;
}

export interface BootstrapPayload {
  currentUserId: string | null;
  realtimeUrl: string | null;
  users: UserProfile[];
  posts: PostDTO[];
  nextPostsCursor: string | null;
  stories: StoryDTO[];
  comments: CommentDTO[];
  notifications: NotificationDTO[];
  conversations: ConversationDTO[];
  messages: MessageDTO[];
}

/**
 * Cached public bootstrap payload used for SSR initial paint and anonymous
 * visitors. Contains zero user-specific or private data.
 */
export async function loadCachedPublicBootstrap(): Promise<BootstrapPayload> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 300 });
  cacheTag("public-bootstrap");
  return loadBootstrapData(null);
}

export async function loadBootstrapData(
  viewerId: string | null
): Promise<BootstrapPayload> {
  const [
    postsPage,
    stories,
    viewerFollows,
    viewerFollowers,
    convBundle,
  ] = await Promise.all([
    loadPostsPage({ viewerId, limit: 20 }),
    loadActiveStories(viewerId),
    viewerId
      ? prisma.follow.findMany({
          where: { followerId: viewerId },
          select: { followingId: true, createdAt: true },
        })
      : Promise.resolve([]),
    viewerId
      ? prisma.follow.findMany({
          where: { followingId: viewerId },
          select: { followerId: true },
        })
      : Promise.resolve([]),
    viewerId
      ? loadUserConversations(viewerId)
      : Promise.resolve({
          conversations: [] as ConversationDTO[],
          latestMessages: [] as MessageDTO[],
        }),
  ]);

  const followingSet = new Set(viewerFollows.map((f) => f.followingId));
  const followingCreatedAtMap = new Map(
    viewerFollows.map((f) => [f.followingId, f.createdAt])
  );
  const followerSet = new Set(viewerFollowers.map((f) => f.followerId));

  const notifications = viewerId
    ? await loadUserNotifications(viewerId, undefined, followingCreatedAtMap)
    : [];

  // Collect only the user IDs actually referenced by the initial viewport + follows
  const neededUserIds = new Set<string>();
  if (viewerId) neededUserIds.add(viewerId);
  for (const p of postsPage.posts) {
    neededUserIds.add(p.authorId);
    if (p.repostedBy) neededUserIds.add(p.repostedBy.id);
  }
  for (const s of stories) {
    neededUserIds.add(s.authorId);
  }
  for (const n of notifications) {
    neededUserIds.add(n.actor.id);
  }
  for (const c of convBundle.conversations) {
    neededUserIds.add(c.participant.id);
  }
  for (const f of viewerFollows.slice(0, 60)) {
    neededUserIds.add(f.followingId);
  }

  const rawUsers =
    neededUserIds.size > 0
      ? await prisma.user.findMany({
          where: { id: { in: Array.from(neededUserIds) } },
          include: {
            _count: {
              select: {
                followers: true,
                following: true,
                posts: true,
              },
            },
          },
        })
      : [];

  const users: UserProfile[] = await Promise.all(
    rawUsers.map(async (u) => {
      const [avatarUrl, bannerUrl] = await Promise.all([
        resolveStoredMediaUrl(u.avatarUrl, u.avatarKey),
        resolveStoredMediaUrl(u.bannerUrl, u.bannerKey),
      ]);
      return {
        id: u.id,
        username: u.username,
        name: u.name,
        email: u.id === viewerId ? u.email : "",
        bio: u.bio,
        location: u.location,
        website: u.website,
        avatarUrl,
        bannerUrl,
        createdAt: u.createdAt.toISOString(),
        followersCount: u._count.followers,
        followingCount: u._count.following,
        postsCount: u._count.posts,
        isFollowing: followingSet.has(u.id),
        followsYou: followerSet.has(u.id),
        hideFollowers: Boolean(u.hideFollowers),
        hideFollowing: Boolean(u.hideFollowing),
        isVerified: Boolean(u.isVerified),
        isAdmin: u.id === viewerId ? isAdminUser(u) : undefined,
      };
    })
  );

  return {
    currentUserId: viewerId,
    realtimeUrl: resolveRealtimeUrl(),
    users,
    posts: postsPage.posts,
    nextPostsCursor: postsPage.nextCursor,
    stories,
    comments: [],
    notifications,
    conversations: convBundle.conversations,
    messages: convBundle.latestMessages,
  };
}
