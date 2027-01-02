import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  loadConversationMessages,
  loadUserConversations,
} from "@/lib/queries/entities";
import {
  isOwnedStorageKey,
  isSafeMediaUrl,
  readJsonBody,
} from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

export async function GET(request: Request) {
  await connection();
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const { searchParams } = new URL(request.url);
    const conversationId = searchParams.get("conversationId");

    if (conversationId) {
      const messages = await loadConversationMessages(conversationId, user.id);
      if (messages === null) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      return NextResponse.json(
        { messages },
        { headers: { "Cache-Control": "private, no-store" } }
      );
    }

    const { conversations, latestMessages } = await loadUserConversations(
      user.id
    );
    return NextResponse.json(
      { conversations, messages: latestMessages },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/messages]", err);
    return NextResponse.json(
      { error: "Failed to load messages." },
      { status: 500 }
    );
  }
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("open"),
    targetUserId: z.string().min(1),
  }),
  z.object({
    action: z.literal("accept"),
    conversationId: z.string().min(1),
  }),
  z.object({
    action: z.literal("decline"),
    conversationId: z.string().min(1),
  }),
  z.object({
    action: z.literal("mark_read"),
    conversationId: z.string().min(1),
  }),
  z.object({
    action: z.literal("typing"),
    conversationId: z.string().min(1),
    isTyping: z.boolean(),
  }),
  z.object({
    action: z.literal("send"),
    conversationId: z.string().min(1),
    type: z.enum(["TEXT", "IMAGE", "VOICE"]).default("TEXT"),
    content: z.string().max(2000).nullable().optional(),
    mediaUrl: z.string().nullable().optional(),
    mediaKey: z.string().nullable().optional(),
    audioDurationSec: z.number().int().min(0).max(600).nullable().optional(),
    audioWaveform: z.array(z.number().min(0).max(100)).max(64).nullable().optional(),
  }),
  z.object({
    action: z.literal("react"),
    messageId: z.string().min(1),
    emoji: z.string().min(1).max(12),
  }),
]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = actionSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid message payload." },
      { status: 400 }
    );
  }

  const data = parsed.data;

  if (data.action === "open") {
    if (data.targetUserId === user.id) {
      return NextResponse.json({ error: "Cannot message yourself." }, { status: 400 });
    }
    const existing = await prisma.conversation.findFirst({
      where: {
        AND: [
          { participants: { some: { userId: user.id } } },
          { participants: { some: { userId: data.targetUserId } } },
        ],
      },
      include: { participants: { include: { user: true } } },
    });

    if (existing) {
      const peerPart = existing.participants.find((p) => p.userId !== user.id);
      if (!peerPart) {
        return NextResponse.json(
          { error: "Conversation peer not found." },
          { status: 404 }
        );
      }
      const peer = peerPart.user;
      return NextResponse.json({
        conversation: {
          id: existing.id,
          participant: {
            id: peer.id,
            username: peer.username,
            name: peer.name,
            avatarUrl: await resolveStoredMediaUrl(peer.avatarUrl, peer.avatarKey),
            location: peer.location,
            isVerified: Boolean(peer.isVerified),
          },
          status: existing.status,
          isOnline: true,
          isTyping: false,
          unreadCount: 0,
          lastMessageAt: existing.lastMessageAt.toISOString(),
        },
      });
    }

    const peer = await prisma.user.findUnique({ where: { id: data.targetUserId } });
    if (!peer) {
      return NextResponse.json({ error: "User not found." }, { status: 404 });
    }

    const targetFollowsSender = await prisma.follow.findUnique({
      where: {
        followerId_followingId: {
          followerId: peer.id,
          followingId: user.id,
        },
      },
    });

    const created = await prisma.conversation.create({
      data: {
        initiatorId: user.id,
        status: targetFollowsSender ? "ACCEPTED" : "REQUEST",
        participants: {
          create: [{ userId: user.id, lastReadAt: new Date() }, { userId: peer.id }],
        },
      },
    });

    return NextResponse.json(
      {
        conversation: {
          id: created.id,
          participant: {
            id: peer.id,
            username: peer.username,
            name: peer.name,
            avatarUrl: await resolveStoredMediaUrl(peer.avatarUrl, peer.avatarKey),
            location: peer.location,
            isVerified: Boolean(peer.isVerified),
          },
          status: created.status,
          isOnline: true,
          isTyping: false,
          unreadCount: 0,
          lastMessageAt: created.lastMessageAt.toISOString(),
        },
      },
      { status: 201 }
    );
  }

  if (data.action === "accept") {
    const convToAccept = await prisma.conversation.findFirst({
      where: {
        id: data.conversationId,
        participants: { some: { userId: user.id } },
      },
      select: { id: true, initiatorId: true, status: true },
    });
    if (!convToAccept) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    if (convToAccept.initiatorId === user.id && convToAccept.status === "REQUEST") {
      return NextResponse.json(
        { error: "Only the recipient can accept a message request." },
        { status: 403 }
      );
    }
    await prisma.conversation.update({
      where: { id: data.conversationId },
      data: { status: "ACCEPTED" },
    });
    return NextResponse.json({ accepted: true });
  }

  if (data.action === "decline") {
    const member = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId: data.conversationId,
          userId: user.id,
        },
      },
    });
    if (!member) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    await prisma.conversation.delete({ where: { id: data.conversationId } });
    return NextResponse.json({ declined: true });
  }

  if (data.action === "mark_read") {
    await prisma.conversationParticipant.updateMany({
      where: { conversationId: data.conversationId, userId: user.id },
      data: { lastReadAt: new Date() },
    });
    await prisma.notification.updateMany({
      where: {
        recipientId: user.id,
        conversationId: data.conversationId,
        type: "MESSAGE",
        read: false,
      },
      data: { read: true },
    });
    return NextResponse.json({ read: true });
  }

  if (data.action === "typing") {
    const nextTypingUntil = data.isTyping
      ? new Date(Date.now() + 4500)
      : null;
    await prisma.$executeRaw`
      UPDATE "ConversationParticipant"
      SET "typingUntil" = ${nextTypingUntil}
      WHERE "conversationId" = ${data.conversationId}
        AND "userId" = ${user.id}
    `;
    return NextResponse.json({ typing: data.isTyping });
  }

  if (data.action === "react") {
    const msg = await prisma.message.findUnique({
      where: { id: data.messageId },
      select: {
        id: true,
        conversation: {
          select: { participants: { where: { userId: user.id } } },
        },
      },
    });
    if (!msg || msg.conversation.participants.length === 0) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const existing = await prisma.messageReaction.findUnique({
      where: {
        messageId_userId_emoji: {
          messageId: data.messageId,
          userId: user.id,
          emoji: data.emoji,
        },
      },
    });
    if (existing) {
      await prisma.messageReaction.delete({ where: { id: existing.id } });
      return NextResponse.json({ active: false });
    }
    await prisma.messageReaction.create({
      data: { messageId: data.messageId, userId: user.id, emoji: data.emoji },
    });
    return NextResponse.json({ active: true });
  }

  // send message
  const conv = await prisma.conversation.findFirst({
    where: {
      id: data.conversationId,
      participants: { some: { userId: user.id } },
    },
    include: { participants: true },
  });
  if (!conv) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!isSafeMediaUrl(data.mediaUrl)) {
    return NextResponse.json({ error: "Invalid media URL." }, { status: 400 });
  }
  if (
    data.mediaKey &&
    !isOwnedStorageKey(data.mediaKey, user.id, {
      allowedFolders: ["messages", "voice"],
    })
  ) {
    return NextResponse.json({ error: "Invalid media key." }, { status: 403 });
  }

  try {
    const created = await prisma.message.create({
      data: {
        conversationId: conv.id,
        senderId: user.id,
        type: data.type,
        content: data.content?.trim() || null,
        mediaUrl: data.mediaUrl ?? null,
        mediaKey: data.mediaKey ?? null,
        audioDurationSec: data.audioDurationSec ?? null,
        audioWaveform: data.audioWaveform ?? undefined,
      },
    });

    await prisma.conversation.update({
      where: { id: conv.id },
      data: { lastMessageAt: created.createdAt },
    });

    await prisma.$executeRaw`
      UPDATE "ConversationParticipant"
      SET "lastReadAt" = ${created.createdAt}, "typingUntil" = NULL
      WHERE "conversationId" = ${conv.id}
        AND "userId" = ${user.id}
    `;

    // Notify the other participant in real time
    const peer = conv.participants.find((p) => p.userId !== user.id);
    if (peer) {
      await prisma.notification
        .create({
          data: {
            actorId: user.id,
            recipientId: peer.userId,
            conversationId: conv.id,
            type: "MESSAGE",
          },
        })
        .catch((err) => {
          console.error("[POST /api/messages notification]", err);
        });
    }

    const resolvedMedia = await resolveStoredMediaUrl(
      created.mediaUrl,
      created.mediaKey
    );

    return NextResponse.json(
      {
        message: {
          id: created.id,
          conversationId: created.conversationId,
          senderId: created.senderId,
          type: created.type,
          content: created.content,
          mediaUrl: resolvedMedia,
          audioDurationSec: created.audioDurationSec,
          audioWaveform: Array.isArray(created.audioWaveform)
            ? created.audioWaveform
            : null,
          callType: created.callType,
          callStatus: created.callStatus,
          callDurationSec: created.callDurationSec,
          reactions: [],
          createdAt: created.createdAt.toISOString(),
          status: "delivered",
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/messages send]", err);
    return NextResponse.json(
      { error: "Could not send message. Please try again." },
      { status: 500 }
    );
  }
}
