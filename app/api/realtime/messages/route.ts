import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  liveConversationMessagesQuery,
  realtime,
} from "@/lib/realtime/server";

const bodySchema = z.object({
  conversationId: z.string().min(1),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = bodySchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "conversationId is required." },
      { status: 400 }
    );
  }

  const membership = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: {
        conversationId: parsed.data.conversationId,
        userId: user.id,
      },
    },
  });
  if (!membership) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const sealed = await realtime.seal({
      query: liveConversationMessagesQuery(parsed.data.conversationId, user.id),
    });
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
