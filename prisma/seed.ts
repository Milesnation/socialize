import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import {
  INITIAL_COMMENTS,
  INITIAL_NOTIFICATIONS,
  INITIAL_POSTS,
  INITIAL_USERS,
} from "../lib/mock-data";
import {
  INITIAL_CONVERSATIONS,
  INITIAL_MESSAGES,
} from "../lib/mock-messenger-data";

const pool = new Pool({
  connectionString: (
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  )?.replace("sslmode=require", "sslmode=verify-full"),
});
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

async function main() {
  console.log("Seeding Socialize Lakebase Postgres database...");

  // 1. Users
  for (const u of INITIAL_USERS) {
    await prisma.user.upsert({
      where: { id: u.id },
      update: {},
      create: {
        id: u.id,
        authUserId: `seed_auth_${u.id}`,
        username: u.username,
        name: u.name,
        email: u.email,
        bio: u.bio,
        location: u.location,
        website: u.website,
        avatarUrl: u.avatarUrl,
        bannerUrl: u.bannerUrl,
        createdAt: new Date(u.createdAt),
      },
    });
  }

  // 2. Follows (maya follows elena & nina; elena & nina follow maya)
  const followPairs: Array<[string, string]> = [
    ["usr_maya", "usr_devon"],
    ["usr_maya", "usr_nina"],
    ["usr_devon", "usr_maya"],
    ["usr_nina", "usr_maya"],
    ["usr_amara", "usr_maya"],
  ];
  for (const [followerId, followingId] of followPairs) {
    await prisma.follow.upsert({
      where: { followerId_followingId: { followerId, followingId } },
      update: {},
      create: { followerId, followingId },
    });
  }

  // 3. Posts & PostImages
  for (const p of INITIAL_POSTS) {
    await prisma.post.upsert({
      where: { id: p.id },
      update: {},
      create: {
        id: p.id,
        authorId: p.authorId,
        content: p.content,
        createdAt: new Date(p.createdAt),
        editedAt: p.editedAt ? new Date(p.editedAt) : null,
        images: {
          create: p.images.map((img) => ({
            id: img.id,
            url: img.url,
            objectKey: `seed_${img.fileKey}`,
            order: img.order,
            alt: img.alt ?? null,
          })),
        },
      },
    });

    if (p.viewerHasLiked) {
      await prisma.like.upsert({
        where: { userId_postId: { userId: "usr_maya", postId: p.id } },
        update: {},
        create: { userId: "usr_maya", postId: p.id },
      });
    }
    if (p.viewerHasBookmarked) {
      await prisma.bookmark.upsert({
        where: { userId_postId: { userId: "usr_maya", postId: p.id } },
        update: {},
        create: { userId: "usr_maya", postId: p.id },
      });
    }
    if (p.viewerHasReposted) {
      await prisma.repost.upsert({
        where: { userId_postId: { userId: "usr_maya", postId: p.id } },
        update: {},
        create: { userId: "usr_maya", postId: p.id },
      });
    }
    if (p.repostedBy) {
      await prisma.repost.upsert({
        where: {
          userId_postId: { userId: p.repostedBy.id, postId: p.id },
        },
        update: {},
        create: {
          userId: p.repostedBy.id,
          postId: p.id,
          createdAt: p.repostedAt ? new Date(p.repostedAt) : new Date(),
        },
      });
    }
  }

  // 4. Comments
  for (const c of INITIAL_COMMENTS) {
    await prisma.comment.upsert({
      where: { id: c.id },
      update: {},
      create: {
        id: c.id,
        postId: c.postId,
        authorId: c.authorId,
        content: c.content,
        createdAt: new Date(c.createdAt),
        editedAt: c.editedAt ? new Date(c.editedAt) : null,
      },
    });
  }

  // 5. Notifications
  for (const n of INITIAL_NOTIFICATIONS) {
    await prisma.notification.upsert({
      where: { id: n.id },
      update: {},
      create: {
        id: n.id,
        recipientId: "usr_maya",
        actorId: n.actor.id,
        type: n.type,
        postId: n.post?.id ?? null,
        commentId: n.comment?.id ?? null,
        read: n.read,
        createdAt: new Date(n.createdAt),
      },
    });
  }

  // 6. Conversations & Messages
  for (const conv of INITIAL_CONVERSATIONS) {
    await prisma.conversation.upsert({
      where: { id: conv.id },
      update: {},
      create: {
        id: conv.id,
        status: conv.status,
        initiatorId: conv.participant.id,
        lastMessageAt: new Date(conv.lastMessageAt),
        participants: {
          create: [
            { userId: "usr_maya" },
            { userId: conv.participant.id },
          ],
        },
      },
    });
  }

  for (const msg of INITIAL_MESSAGES) {
    await prisma.message.upsert({
      where: { id: msg.id },
      update: {},
      create: {
        id: msg.id,
        conversationId: msg.conversationId,
        senderId: msg.senderId,
        type: msg.type,
        content: msg.content,
        mediaUrl: msg.mediaUrl ?? null,
        audioDurationSec: msg.audioDurationSec ?? null,
        audioWaveform: msg.audioWaveform ?? undefined,
        callType: msg.callType ?? null,
        callStatus: msg.callStatus ?? null,
        callDurationSec: msg.callDurationSec ?? null,
        createdAt: new Date(msg.createdAt),
      },
    });

    for (const r of msg.reactions) {
      for (const uid of r.userIds) {
        await prisma.messageReaction.upsert({
          where: {
            messageId_userId_emoji: {
              messageId: msg.id,
              userId: uid,
              emoji: r.emoji,
            },
          },
          update: {},
          create: {
            messageId: msg.id,
            userId: uid,
            emoji: r.emoji,
          },
        });
      }
    }
  }

  const [userCount, postCount, commentCount, convCount, msgCount] =
    await Promise.all([
      prisma.user.count(),
      prisma.post.count(),
      prisma.comment.count(),
      prisma.conversation.count(),
      prisma.message.count(),
    ]);

  console.log(
    `Seed complete: ${userCount} users, ${postCount} posts, ${commentCount} comments, ${convCount} conversations, ${msgCount} messages.`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
