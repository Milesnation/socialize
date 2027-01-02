import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { mintAgoraRtcToken } from "@/lib/agora";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

const startCallSchema = z.object({
  conversationId: z.string().min(1),
  type: z.enum(["AUDIO", "VIDEO"]),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = startCallSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid call request." }, { status: 400 });
  }

  const conv = await prisma.conversation.findFirst({
    where: {
      id: parsed.data.conversationId,
      participants: { some: { userId: user.id } },
    },
    include: {
      participants: { include: { user: true } },
    },
  });

  if (!conv) {
    return NextResponse.json({ error: "Conversation not found." }, { status: 404 });
  }
  if (conv.status !== "ACCEPTED") {
    return NextResponse.json(
      { error: "Accept this message request before starting a call." },
      { status: 403 }
    );
  }

  const peer = conv.participants.find((p) => p.userId !== user.id)?.user;
  if (!peer) {
    return NextResponse.json({ error: "Recipient not found." }, { status: 404 });
  }

  // Close any stale ringing calls in this conversation
  await prisma.callSession.updateMany({
    where: {
      conversationId: conv.id,
      status: "RINGING",
    },
    data: {
      status: "MISSED",
      endedAt: new Date(),
    },
  });

  const channelName = `call_${conv.id.slice(-10)}_${Date.now().toString(36)}`;
  const call = await prisma.callSession.create({
    data: {
      conversationId: conv.id,
      callerId: user.id,
      calleeId: peer.id,
      channelName,
      type: parsed.data.type,
      status: "RINGING",
    },
  });

  const agora = mintAgoraRtcToken(channelName, user.id);

  return NextResponse.json(
    {
      call: {
        id: call.id,
        conversationId: call.conversationId,
        channelName: call.channelName,
        type: call.type,
        status: call.status,
        startedAt: call.startedAt.toISOString(),
        peer: {
          id: peer.id,
          username: peer.username,
          name: peer.name,
          avatarUrl: await resolveStoredMediaUrl(peer.avatarUrl, peer.avatarKey),
          isVerified: Boolean(peer.isVerified),
        },
      },
      agora,
    },
    { status: 201 }
  );
}
