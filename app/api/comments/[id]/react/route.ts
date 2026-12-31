import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const reactSchema = z.object({
  emoji: z.string().trim().min(1).max(12),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: commentId } = await context.params;
  const parsed = reactSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid reaction emoji." }, { status: 400 });
  }

  const comment = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { id: true },
  });
  if (!comment) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }

  const lockKey = `comment_react:${commentId}:${user.id}:${parsed.data.emoji}`;
  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`;

    const existing = await tx.commentReaction.findUnique({
      where: {
        commentId_userId_emoji: {
          commentId,
          userId: user.id,
          emoji: parsed.data.emoji,
        },
      },
    });

    if (existing) {
      await tx.commentReaction.delete({ where: { id: existing.id } });
      return { active: false };
    }

    await tx.commentReaction.create({
      data: {
        commentId,
        userId: user.id,
        emoji: parsed.data.emoji,
      },
    });

    return { active: true };
  });

  return NextResponse.json(result);
}
