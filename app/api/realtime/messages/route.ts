import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  liveConversationMessagesQuery,
  liveUserMessagesQuery,
  realtime,
} from "@/lib/realtime/server";

const bodySchema = z
  .object({
    conversationId: z.string().min(1).optional(),
  })
  .optional();

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let rawBody: unknown = undefined;
  try {
    const text = await request.text();
    if (text.trim()) {
      rawBody = JSON.parse(text);
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid conversationId." },
      { status: 400 }
    );
  }

  const conversationId = parsed.data?.conversationId;

  if (conversationId) {
    const membership = await prisma.conversationParticipant.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId: user.id,
        },
      },
    });
    if (!membership) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  }

  try {
    const query = conversationId
      ? liveConversationMessagesQuery(conversationId, user.id)
      : liveUserMessagesQuery(user.id);
    const sealed = await realtime.seal({ query });
    return NextResponse.json(sealed, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[POST /api/realtime/messages]", err);
    return NextResponse.json(
      { error: "Failed to seal live messages query." },
      { status: 500 }
    );
  }
}
