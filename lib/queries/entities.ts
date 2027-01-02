import "server-only";
import { isAdminUser } from "@/lib/auth/admin";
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

function postInclude(viewerId: string | null) {
  return {
    author: true,
    images: { orderBy: { order: "asc" as const } },
    likes: viewerId
      ? { where: { userId: viewerId }, select: { id: true } }
      : (false as const),
    reposts: {
      orderBy: { createdAt: "desc" as const },
      include: {
        user: {
          select: { id: true, username: true, name: true, isVerified: true },
        },
      },
    },
    bookmarks: viewerId
      ? { where: { userId: viewerId }, select: { id: true } }
      : (false as const),
    _count: {
      select: { likes: true, comments: true, reposts: true },
    },
  };
}

type RawPostRow = NonNullable<
  Awaited<ReturnType<typeof prisma.post.findFirst<{ include: ReturnType<typeof postInclude> }>>>
>;

export async function serializePost(
  p: RawPostRow,
  viewerId: string | null,
  userAvatarMap?: Map<string, string | null>
): Promise<PostDTO> {
  const [resolvedImages, resolvedAuthorAvatar] = await Promise.all([
    Promise.all(
      p.images.map(async (img) => ({
        id: img.id,
        url: (await resolveStoredMediaUrl(img.url, img.objectKey)) ?? img.url,
        fileKey: img.objectKey,
        order: img.order,
        alt: img.alt ?? undefined,
      }))
    ),
    userAvatarMap && userAvatarMap.has(p.author.id)
      ? Promise.resolve(userAvatarMap.get(p.author.id) ?? null)
      : resolveStoredMediaUrl(p.author.avatarUrl, p.author.avatarKey),
  ]);

  const viewerHasReposted = viewerId
    ? p.reposts.some((r) => r.userId === viewerId)
    : false;
  const latestOtherRepost = p.reposts.find((r) => r.userId !== p.authorId);

  return {
    id: p.id,
    authorId: p.authorId,
    author: {
      id: p.author.id,
      username: p.author.username,
      name: p.author.name,
      avatarUrl: resolvedAuthorAvatar,
      location: p.author.location,
      isVerified: Boolean(p.author.isVerified),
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
    viewerHasBookmarked: Array.isArray(p.bookmarks) && p.bookmarks.length > 0,
    repostedBy: latestOtherRepost
      ? {
          id: latestOtherRepost.user.id,
          username: latestOtherRepost.user.username,
          name: latestOtherRepost.user.name,
          isVerified: Boolean(latestOtherRepost.user.isVerified),
        }
      : null,
    repostedAt: latestOtherRepost
      ? latestOtherRepost.createdAt.toISOString()
      : null,
  };
}

export async function loadPostsPage(options: {
  viewerId: string | null;
  cursor?: string | null;
  limit?: number;
  authorId?: string | null;
  bookmarked?: boolean;
}): Promise<{ posts: PostDTO[]; nextCursor: string | null }> {
  const limit = Math.max(1, Math.min(50, options.limit ?? 20));
  const { viewerId, cursor, authorId, bookmarked } = options;

  const where = bookmarked && viewerId
    ? { bookmarks: { some: { userId: viewerId } } }
    : authorId
    ? {
        OR: [
          { authorId },
          { reposts: { some: { userId: authorId } } },
        ],
      }
    : undefined;

  const rows = await prisma.post.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    include: postInclude(viewerId),
  });

  let nextCursor: string | null = null;
  if (rows.length > limit) {
    rows.pop();
    nextCursor = rows[rows.length - 1]?.id ?? null;
  }

  const posts = await Promise.all(
    rows.map((p) => serializePost(p as unknown as RawPostRow, viewerId))
  );
  return { posts, nextCursor };
}

export async function loadPostById(
  postId: string,
  viewerId: string | null
): Promise<PostDTO | null> {
  const row = await prisma.post.findUnique({
    where: { id: postId },
    include: postInclude(viewerId),
  });
  if (!row) return null;
  return serializePost(row as unknown as RawPostRow, viewerId);
}

export async function loadCommentsForPost(
  postId: string
): Promise<CommentDTO[]> {
  const rawComments = await prisma.comment.findMany({
    where: { postId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { author: true, reactions: true },
  });

  return Promise.all(
    rawComments.map(async (c) => {
      const grouped = new Map<string, string[]>();
      for (const r of c.reactions) {
        const list = grouped.get(r.emoji) ?? [];
        list.push(r.userId);
        grouped.set(r.emoji, list);
      }
      const avatarUrl = await resolveStoredMediaUrl(
        c.author.avatarUrl,
        c.author.avatarKey
      );
      return {
        id: c.id,
        postId: c.postId,
        authorId: c.authorId,
        parentId: c.parentId,
        author: {
          id: c.author.id,
          username: c.author.username,
          name: c.author.name,
          avatarUrl,
          isVerified: Boolean(c.author.isVerified),
        },
        content: c.content,
        reactions: Array.from(grouped.entries()).map(([emoji, userIds]) => ({
          emoji,
          userIds,
        })),
        createdAt: c.createdAt.toISOString(),
        editedAt: c.editedAt ? c.editedAt.toISOString() : null,
      } satisfies CommentDTO;
    })
  );
}

export async function loadActiveStories(
  viewerId: string | null,
  userAvatarMap?: Map<string, string | null>
): Promise<StoryDTO[]> {
  const now = new Date();
  const [rawStories, ownStoryViews] = await Promise.all([
    prisma.story.findMany({
      where: { expiresAt: { gt: now } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: 60,
      include: {
        author: true,
        _count: { select: { views: true } },
        views: viewerId
          ? { where: { viewerId }, select: { viewerId: true } }
          : false,
      },
    }),
    viewerId
      ? prisma.storyView.findMany({
          where: { story: { authorId: viewerId, expiresAt: { gt: now } } },
          orderBy: { viewedAt: "desc" },
          include: {
            viewer: {
              select: {
                id: true,
                username: true,
                name: true,
                avatarUrl: true,
                avatarKey: true,
                isVerified: true,
              },
            },
          },
        })
      : Promise.resolve([]),
  ]);

  const viewersByStory = new Map<
    string,
    Array<{
      id: string;
      username: string;
      name: string;
      avatarUrl: string | null;
      isVerified: boolean;
      viewedAt: string;
    }>
  >();

  if (ownStoryViews.length > 0) {
    const resolvedViewEntries = await Promise.all(
      ownStoryViews.map(async (v) => ({
        storyId: v.storyId,
        viewer: {
          id: v.viewer.id,
          username: v.viewer.username,
          name: v.viewer.name,
          avatarUrl:
            userAvatarMap && userAvatarMap.has(v.viewer.id)
              ? userAvatarMap.get(v.viewer.id) ?? null
              : await resolveStoredMediaUrl(
                  v.viewer.avatarUrl,
                  v.viewer.avatarKey
                ),
          isVerified: Boolean(v.viewer.isVerified),
          viewedAt: v.viewedAt.toISOString(),
        },
      }))
    );
    for (const entry of resolvedViewEntries) {
      const list = viewersByStory.get(entry.storyId) ?? [];
      list.push(entry.viewer);
      viewersByStory.set(entry.storyId, list);
    }
  }

  return Promise.all(
    rawStories.map(async (s) => {
      const [resolvedMedia, resolvedAuthorAvatar] = await Promise.all([
        resolveStoredMediaUrl(s.mediaUrl, s.mediaKey),
        userAvatarMap && userAvatarMap.has(s.author.id)
          ? Promise.resolve(userAvatarMap.get(s.author.id) ?? null)
          : resolveStoredMediaUrl(s.author.avatarUrl, s.author.avatarKey),
      ]);
      const isAuthor = viewerId === s.authorId;
      const viewerHasViewed = Boolean(
        isAuthor || (Array.isArray(s.views) && s.views.length > 0)
      );

      return {
        id: s.id,
        authorId: s.authorId,
        author: {
          id: s.author.id,
          username: s.author.username,
          name: s.author.name,
          avatarUrl: resolvedAuthorAvatar,
          isVerified: Boolean(s.author.isVerified),
        },
        mediaUrl: resolvedMedia,
        caption: s.caption,
        bgGradient: s.bgGradient,
        createdAt: s.createdAt.toISOString(),
        expiresAt: s.expiresAt.toISOString(),
        viewsCount: s._count.views,
        viewerHasViewed,
        viewers: isAuthor ? viewersByStory.get(s.id) ?? [] : undefined,
      } satisfies StoryDTO;
    })
  );
}

export async function loadUserNotifications(
  viewerId: string,
  userAvatarMap?: Map<string, string | null>,
  followingCreatedAtMap?: Map<string, Date>
): Promise<NotificationDTO[]> {
  const [rawNotifs, follows] = await Promise.all([
    prisma.notification.findMany({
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
    }),
    followingCreatedAtMap
      ? Promise.resolve(null)
      : prisma.follow.findMany({
          where: { followerId: viewerId },
          select: { followingId: true, createdAt: true },
        }),
  ]);

  const followMap =
    followingCreatedAtMap ??
    new Map((follows ?? []).map((f) => [f.followingId, f.createdAt]));

  return Promise.all(
    rawNotifs.map(async (n) => {
      const firstImg = n.post?.images[0];
      const [postImageUrl, actorAvatar] = await Promise.all([
        firstImg
          ? resolveStoredMediaUrl(firstImg.url, firstImg.objectKey)
          : Promise.resolve(null),
        userAvatarMap && userAvatarMap.has(n.actor.id)
          ? Promise.resolve(userAvatarMap.get(n.actor.id) ?? null)
          : resolveStoredMediaUrl(n.actor.avatarUrl, n.actor.avatarKey),
      ]);
      const viewerFollowedActorAt = followMap.get(n.actor.id);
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
          avatarUrl: actorAvatar,
          isVerified: Boolean(n.actor.isVerified),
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
  );
}

export async function loadUserConversations(
  viewerId: string,
  userAvatarMap?: Map<string, string | null>
): Promise<{
  conversations: ConversationDTO[];
  latestMessages: MessageDTO[];
}> {
  const [rawConvs, unreadRows] = await Promise.all([
    prisma.conversation.findMany({
      where: { participants: { some: { userId: viewerId } } },
      orderBy: { lastMessageAt: "desc" },
      take: 30,
      include: {
        participants: { include: { user: true } },
        messages: {
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          include: { reactions: true },
        },
      },
    }),
    pgPool.query<{ conversationId: string; unreadCount: number }>(
      `
        SELECT
          cp."conversationId",
          COUNT(m."id")::int AS "unreadCount"
        FROM "ConversationParticipant" cp
        LEFT JOIN "Message" m
          ON m."conversationId" = cp."conversationId"
         AND m."senderId" <> $1
         AND (cp."lastReadAt" IS NULL OR m."createdAt" > cp."lastReadAt")
        WHERE cp."userId" = $1
        GROUP BY cp."conversationId"
      `,
      [viewerId]
    ),
  ]);

  const unreadMap = new Map(
    unreadRows.rows.map((r) => [r.conversationId, r.unreadCount])
  );

  const [conversationsWithNulls, latestMessages] = await Promise.all([
    Promise.all(
      rawConvs.map(async (conv) => {
        const peerPart = conv.participants.find((p) => p.userId !== viewerId);
        if (!peerPart) return null;
        const avatarUrl =
          userAvatarMap && userAvatarMap.has(peerPart.user.id)
            ? userAvatarMap.get(peerPart.user.id) ?? null
            : await resolveStoredMediaUrl(
                peerPart.user.avatarUrl,
                peerPart.user.avatarKey
              );
        return {
          id: conv.id,
          participant: {
            id: peerPart.user.id,
            username: peerPart.user.username,
            name: peerPart.user.name,
            avatarUrl,
            location: peerPart.user.location,
            isVerified: Boolean(peerPart.user.isVerified),
          },
          status: conv.status,
          isOnline: true as boolean,
          isTyping: Boolean(
            peerPart.typingUntil && peerPart.typingUntil.getTime() > Date.now()
          ),
          unreadCount: unreadMap.get(conv.id) ?? 0,
          lastMessageAt: conv.lastMessageAt.toISOString(),
        } as ConversationDTO;
      })
    ),
    Promise.all(
      rawConvs.flatMap((conv) =>
        conv.messages.map(async (m) => {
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
    ),
  ]);

  const conversations = conversationsWithNulls.filter(
    (c): c is ConversationDTO => c !== null
  );

  return { conversations, latestMessages };
}

export async function loadConversationMessages(
  conversationId: string,
  viewerId: string,
  limit = 60
): Promise<MessageDTO[] | null> {
  const member = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId: viewerId },
    },
    select: { conversationId: true },
  });
  if (!member) return null;

  const rows = await prisma.message.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit,
    include: { reactions: true },
  });

  const chronological = [...rows].reverse();
  return Promise.all(
    chronological.map(async (m) => {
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
        reactions: Array.from(grouped.entries()).map(([emoji, userIds]) => ({
          emoji,
          userIds,
        })),
        createdAt: m.createdAt.toISOString(),
        status: "read",
      } satisfies MessageDTO;
    })
  );
}

interface ProfileRow {
  id: string;
  username: string;
  name: string;
  email: string;
  bio: string | null;
  location: string | null;
  website: string | null;
  avatarUrl: string | null;
  avatarKey: string | null;
  bannerUrl: string | null;
  bannerKey: string | null;
  hideFollowers: boolean;
  hideFollowing: boolean;
  isVerified: boolean;
  isAdmin: boolean;
  createdAt: Date;
  followersCount: number;
  followingCount: number;
  postsCount: number;
}

export async function loadProfileByUsername(
  username: string,
  viewerId: string | null
): Promise<UserProfile | null> {
  const cleaned = username.trim();
  if (!cleaned) return null;

  const result = await pgPool.query<ProfileRow>(
    `
      SELECT
        u."id",
        u."username",
        u."name",
        u."email",
        u."bio",
        u."location",
        u."website",
        u."avatarUrl",
        u."avatarKey",
        u."bannerUrl",
        u."bannerKey",
        u."hideFollowers",
        u."hideFollowing",
        u."isVerified",
        u."isAdmin",
        u."createdAt",
        (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followingId" = u."id") AS "followersCount",
        (SELECT COUNT(*)::int FROM "Follow" f WHERE f."followerId" = u."id") AS "followingCount",
        (SELECT COUNT(*)::int FROM "Post" p WHERE p."authorId" = u."id") AS "postsCount"
      FROM "User" u
      WHERE LOWER(u."username") = LOWER($1)
      LIMIT 1
    `,
    [cleaned]
  );

  const row = result.rows[0];
  if (!row) return null;

  const [isFollowingRow, followsYouRow, avatarUrl, bannerUrl] =
    await Promise.all([
      viewerId && viewerId !== row.id
        ? prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: viewerId,
                followingId: row.id,
              },
            },
            select: { followerId: true },
          })
        : Promise.resolve(null),
      viewerId && viewerId !== row.id
        ? prisma.follow.findUnique({
            where: {
              followerId_followingId: {
                followerId: row.id,
                followingId: viewerId,
              },
            },
            select: { followerId: true },
          })
        : Promise.resolve(null),
      resolveStoredMediaUrl(row.avatarUrl, row.avatarKey),
      resolveStoredMediaUrl(row.bannerUrl, row.bannerKey),
    ]);

  return {
    id: row.id,
    username: row.username,
    name: row.name,
    email: viewerId === row.id ? row.email : "",
    bio: row.bio,
    location: row.location,
    website: row.website,
    avatarUrl,
    bannerUrl,
    createdAt:
      row.createdAt instanceof Date
        ? row.createdAt.toISOString()
        : new Date(row.createdAt).toISOString(),
    followersCount: row.followersCount,
    followingCount: row.followingCount,
    postsCount: row.postsCount,
    isFollowing: Boolean(isFollowingRow),
    followsYou: Boolean(followsYouRow),
    hideFollowers: Boolean(row.hideFollowers),
    hideFollowing: Boolean(row.hideFollowing),
    isVerified: Boolean(row.isVerified),
    isAdmin: viewerId === row.id ? isAdminUser(row) : undefined,
  };
}

export async function loadProfileWithPosts(
  username: string,
  viewerId: string | null
): Promise<{ user: UserProfile; posts: PostDTO[] } | null> {
  const user = await loadProfileByUsername(username, viewerId);
  if (!user) return null;
  const { posts } = await loadPostsPage({
    viewerId,
    authorId: user.id,
    limit: 40,
  });
  return { user, posts };
}
