import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { pgPool, prisma } from "@/lib/prisma";
import { resolveStoredMediaUrl } from "@/lib/storage";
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
  const now = new Date();
  const [
    rawUsers,
    privacyRows,
    rawPosts,
    rawStories,
    rawComments,
    viewerFollows,
    viewerFollowers,
    rawNotifs,
    rawConvs,
  ] = await Promise.all([
    prisma.user.findMany({
      orderBy: { createdAt: "asc" },
      include: {
        _count: {
          select: {
            followers: true,
            following: true,
            posts: true,
          },
        },
      },
    }),
    pgPool.query<{
      id: string;
      hideFollowers: boolean;
      hideFollowing: boolean;
    }>(`SELECT "id", "hideFollowers", "hideFollowing" FROM "User"`),
    prisma.post.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 50,
      include: {
        author: true,
        images: { orderBy: { order: "asc" } },
        likes: viewerId
          ? { where: { userId: viewerId }, select: { id: true } }
          : false,
        reposts: {
          orderBy: { createdAt: "desc" },
          include: {
            user: { select: { id: true, username: true, name: true } },
          },
        },
        bookmarks: viewerId
          ? { where: { userId: viewerId }, select: { id: true } }
          : false,
        _count: {
          select: { likes: true, comments: true, reposts: true },
        },
      },
    }),
    prisma.story.findMany({
      where: { expiresAt: { gt: now } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 100,
      include: {
        author: true,
        views: {
          orderBy: { viewedAt: "desc" },
          include: {
            viewer: {
              select: {
                id: true,
                username: true,
                name: true,
                avatarUrl: true,
                avatarKey: true,
              },
            },
          },
        },
      },
    }),
    prisma.comment.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 150,
      include: { author: true, reactions: true },
    }),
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
      ? prisma.notification.findMany({
          where: { recipientId: viewerId, type: { not: "MESSAGE" } },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 50,
          include: {
            actor: true,
            post: {
              include: { images: { orderBy: { order: "asc" }, take: 1 } },
            },
            comment: true,
          },
        })
      : Promise.resolve([]),
    viewerId
      ? prisma.conversation.findMany({
          where: { participants: { some: { userId: viewerId } } },
          orderBy: { lastMessageAt: "desc" },
          take: 30,
          include: {
            participants: { include: { user: true } },
            messages: {
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 40,
              include: { reactions: true },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const followingSet = new Set(viewerFollows.map((f) => f.followingId));
  const followingCreatedAtMap = new Map(
    viewerFollows.map((f) => [f.followingId, f.createdAt])
  );
  const followerSet = new Set(viewerFollowers.map((f) => f.followerId));
  const privacyMap = new Map(
    privacyRows.rows.map((row) => [
      row.id,
      {
        hideFollowers: Boolean(row.hideFollowers),
        hideFollowing: Boolean(row.hideFollowing),
      },
    ])
  );

  // Resolve media URLs for user avatars & banners
  const users: UserProfile[] = await Promise.all(
    rawUsers.map(async (u) => {
      const privacy = privacyMap.get(u.id);
      return {
        id: u.id,
        username: u.username,
        name: u.name,
        email: u.id === viewerId ? u.email : "",
        bio: u.bio,
        location: u.location,
        website: u.website,
        avatarUrl: await resolveStoredMediaUrl(u.avatarUrl, u.avatarKey),
        bannerUrl: await resolveStoredMediaUrl(u.bannerUrl, u.bannerKey),
        createdAt: u.createdAt.toISOString(),
        followersCount: u._count.followers,
        followingCount: u._count.following,
        postsCount: u._count.posts,
        isFollowing: followingSet.has(u.id),
        followsYou: followerSet.has(u.id),
        hideFollowers: privacy?.hideFollowers ?? Boolean(u.hideFollowers),
        hideFollowing: privacy?.hideFollowing ?? Boolean(u.hideFollowing),
      };
    })
  );

  const userAvatarMap = new Map(users.map((u) => [u.id, u.avatarUrl]));

  const [posts, stories, notifications, messages] = await Promise.all([
    Promise.all(
      rawPosts.map(async (p) => {
        const resolvedImages = await Promise.all(
          p.images.map(async (img) => ({
            id: img.id,
            url:
              (await resolveStoredMediaUrl(img.url, img.objectKey)) ?? img.url,
            fileKey: img.objectKey,
            order: img.order,
            alt: img.alt ?? undefined,
          }))
        );

        const viewerHasReposted = viewerId
          ? p.reposts.some((r) => r.userId === viewerId)
          : false;
        const latestOtherRepost = p.reposts.find(
          (r) => r.userId !== p.authorId
        );

        return {
          id: p.id,
          authorId: p.authorId,
          author: {
            id: p.author.id,
            username: p.author.username,
            name: p.author.name,
            avatarUrl: userAvatarMap.get(p.author.id) ?? p.author.avatarUrl,
            location: p.author.location,
          },
          content: p.content,
          images: resolvedImages,
          createdAt: p.createdAt.toISOString(),
          editedAt: p.editedAt ? p.editedAt.toISOString() : null,
          likesCount: p._count.likes,
          commentsCount: p._count.comments,
          repostsCount: p._count.reposts,
          viewerHasLiked: Array.isArray(p.likes) && p.likes.length > 0,
          viewerHasReposted,
          viewerHasBookmarked:
            Array.isArray(p.bookmarks) && p.bookmarks.length > 0,
          repostedBy: latestOtherRepost ? latestOtherRepost.user : null,
          repostedAt: latestOtherRepost
            ? latestOtherRepost.createdAt.toISOString()
            : null,
        } satisfies PostDTO;
      })
    ),
    Promise.all(
      rawStories.map(async (s) => {
        const resolvedMedia = await resolveStoredMediaUrl(
          s.mediaUrl,
          s.mediaKey
        );
        const isAuthor = viewerId === s.authorId;
        const viewerHasViewed = Boolean(
          isAuthor || (viewerId && s.views.some((v) => v.viewerId === viewerId))
        );

        return {
          id: s.id,
          authorId: s.authorId,
          author: {
            id: s.author.id,
            username: s.author.username,
            name: s.author.name,
            avatarUrl: userAvatarMap.get(s.author.id) ?? s.author.avatarUrl,
          },
          mediaUrl: resolvedMedia,
          caption: s.caption,
          bgGradient: s.bgGradient,
          createdAt: s.createdAt.toISOString(),
          expiresAt: s.expiresAt.toISOString(),
          viewsCount: s.views.length,
          viewerHasViewed,
          viewers: isAuthor
            ? s.views.map((v) => ({
                id: v.viewer.id,
                username: v.viewer.username,
                name: v.viewer.name,
                avatarUrl:
                  userAvatarMap.get(v.viewer.id) ?? v.viewer.avatarUrl,
                viewedAt: v.viewedAt.toISOString(),
              }))
            : undefined,
        } satisfies StoryDTO;
      })
    ),
    viewerId
      ? Promise.all(
          rawNotifs.map(async (n) => {
            const firstImg = n.post?.images[0];
            const postImageUrl = firstImg
              ? await resolveStoredMediaUrl(firstImg.url, firstImg.objectKey)
              : null;
            const viewerFollowedActorAt = followingCreatedAtMap.get(n.actor.id);
            const isFollowBack =
              n.type === "FOLLOW" &&
              viewerFollowedActorAt !== undefined &&
              viewerFollowedActorAt.getTime() <= n.createdAt.getTime();
            return {
              id: n.id,
              type: n.type,
              read: n.read,
              createdAt: n.createdAt.toISOString(),
              isFollowBack,
              conversationId: n.conversationId,
              actor: {
                id: n.actor.id,
                username: n.actor.username,
                name: n.actor.name,
                avatarUrl:
                  userAvatarMap.get(n.actor.id) ?? n.actor.avatarUrl,
              },
              post: n.post
                ? {
                    id: n.post.id,
                    content: n.post.content,
                    imageUrl: postImageUrl,
                  }
                : null,
              comment: n.comment
                ? { id: n.comment.id, content: n.comment.content }
                : null,
            } satisfies NotificationDTO;
          })
        )
      : Promise.resolve([] as NotificationDTO[]),
    viewerId
      ? Promise.all(
          rawConvs.flatMap((conv) =>
            [...conv.messages].reverse().map(async (m) => {
              const grouped = new Map<string, string[]>();
              for (const r of m.reactions) {
                const list = grouped.get(r.emoji) ?? [];
                list.push(r.userId);
                grouped.set(r.emoji, list);
              }
              return {
                id: m.id,
                conversationId: m.conversationId,
                senderId: m.senderId,
                type: m.type,
                content: m.content,
                mediaUrl: await resolveStoredMediaUrl(m.mediaUrl, m.mediaKey),
                audioDurationSec: m.audioDurationSec,
                audioWaveform: Array.isArray(m.audioWaveform)
                  ? (m.audioWaveform as number[])
                  : null,
                callType: m.callType,
                callStatus: m.callStatus,
                callDurationSec: m.callDurationSec,
                reactions: Array.from(grouped.entries()).map(
                  ([emoji, userIds]) => ({
                    emoji,
                    userIds,
                  })
                ),
                createdAt: m.createdAt.toISOString(),
                status: "read",
              } satisfies MessageDTO;
            })
          )
        )
      : Promise.resolve([] as MessageDTO[]),
  ]);

  const comments: CommentDTO[] = rawComments.map((c) => {
    const grouped = new Map<string, string[]>();
    for (const r of c.reactions) {
      const list = grouped.get(r.emoji) ?? [];
      list.push(r.userId);
      grouped.set(r.emoji, list);
    }
    return {
      id: c.id,
      postId: c.postId,
      authorId: c.authorId,
      parentId: c.parentId,
      author: {
        id: c.author.id,
        username: c.author.username,
        name: c.author.name,
        avatarUrl: userAvatarMap.get(c.author.id) ?? c.author.avatarUrl,
      },
      content: c.content,
      reactions: Array.from(grouped.entries()).map(([emoji, userIds]) => ({
        emoji,
        userIds,
      })),
      createdAt: c.createdAt.toISOString(),
      editedAt: c.editedAt ? c.editedAt.toISOString() : null,
    };
  });

  const conversations: ConversationDTO[] = viewerId
    ? rawConvs
        .map((conv) => {
          const peerPart = conv.participants.find((p) => p.userId !== viewerId);
          const selfPart = conv.participants.find((p) => p.userId === viewerId);
          if (!peerPart) return null;

          const unreadCount = conv.messages.filter(
            (m) =>
              m.senderId !== viewerId &&
              (!selfPart?.lastReadAt || m.createdAt > selfPart.lastReadAt)
          ).length;

          return {
            id: conv.id,
            participant: {
              id: peerPart.user.id,
              username: peerPart.user.username,
              name: peerPart.user.name,
              avatarUrl:
                userAvatarMap.get(peerPart.user.id) ?? peerPart.user.avatarUrl,
              location: peerPart.user.location,
            },
            status: conv.status,
            isOnline: true as boolean,
            isTyping: Boolean(
              peerPart.typingUntil &&
                peerPart.typingUntil.getTime() > Date.now()
            ),
            unreadCount,
            lastMessageAt: conv.lastMessageAt.toISOString(),
          } as ConversationDTO;
        })
        .filter((c): c is ConversationDTO => c !== null)
    : [];

  return {
    currentUserId: viewerId,
    realtimeUrl: resolveRealtimeUrl(),
    users,
    posts,
    stories,
    comments,
    notifications,
    conversations,
    messages,
  };
}
