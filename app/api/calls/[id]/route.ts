import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { mintAgoraRtcToken } from "@/lib/agora";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const patchCallSchema = z.object({
  action: z.enum(["accept", "decline", "end"]),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const parsed = patchCallSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid call action." }, { status: 400 });
  }

  const call = await prisma.callSession.findUnique({ where: { id } });
  if (!call) {
    return NextResponse.json({ error: "Call not found." }, { status: 404 });
  }
  if (call.callerId !== user.id && call.calleeId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { action } = parsed.data;

  if (action === "accept") {
    if (call.calleeId !== user.id) {
      return NextResponse.json(
        { error: "Only the call recipient can accept." },
        { status: 403 }
      );
    }
    if (call.status !== "RINGING" && call.status !== "ACTIVE") {
      return NextResponse.json(
        { error: "This call has already ended." },
        { status: 409 }
      );
    }

    const updated = await prisma.callSession.update({
      where: { id },
      data: {
        status: "ACTIVE",
        answeredAt: call.answeredAt ?? new Date(),
      },
    });
    const agora = mintAgoraRtcToken(updated.channelName, user.id);
    return NextResponse.json({ call: updated, agora });
  }

  if (action === "decline") {
    if (call.status === "RINGING") {
      const updated = await prisma.callSession.update({
        where: { id },
        data: { status: "DECLINED", endedAt: new Date() },
      });

      const msg = await prisma.message.create({
        data: {
          conversationId: call.conversationId,
          senderId: call.callerId,
          type: "CALL_EVENT",
          callType: call.type,
          callStatus: "DECLINED",
          callDurationSec: 0,
        },
      });
      await prisma.conversation.update({
        where: { id: call.conversationId },
        data: { lastMessageAt: msg.createdAt },
      });

      return NextResponse.json({ call: updated, messageId: msg.id });
    }
    return NextResponse.json({ call });
  }

  // action === "end"
  if (call.status === "RINGING" || call.status === "ACTIVE") {
    const now = new Date();
    const wasAnswered = Boolean(call.answeredAt);
    const durationSec = call.answeredAt
      ? Math.max(1, Math.floor((now.getTime() - call.answeredAt.getTime()) / 1000))
      : 0;

    const updated = await prisma.callSession.update({
      where: { id },
      data: {
        status: wasAnswered ? "ENDED" : "MISSED",
        endedAt: now,
      },
    });

    const msg = await prisma.message.create({
      data: {
        conversationId: call.conversationId,
        senderId: call.callerId,
        type: "CALL_EVENT",
        callType: call.type,
        callStatus: wasAnswered ? "COMPLETED" : "MISSED",
        callDurationSec: durationSec,
      },
    });
    await prisma.conversation.update({
      where: { id: call.conversationId },
      data: { lastMessageAt: msg.createdAt },
    });

    if (!wasAnswered) {
      await prisma.notification.create({
        data: {
          actorId: call.callerId,
          recipientId: call.calleeId,
          conversationId: call.conversationId,
          type: "MISSED_CALL",
        },
      });
    }

    return NextResponse.json({ call: updated, messageId: msg.id, durationSec });
  }

  return NextResponse.json({ call });
}
