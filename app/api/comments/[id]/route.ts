import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isWithinEditWindow } from "@/lib/domain/edit-window";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const updateSchema = z.object({
  content: z.string().trim().min(1).max(300),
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
  const existing = await prisma.comment.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isWithinEditWindow(existing.createdAt)) {
    return NextResponse.json(
      { error: "The 1-hour edit window has expired for this comment." },
      { status: 403 }
    );
  }

  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Comments must be between 1 and 300 characters." },
      { status: 400 }
    );
  }

  const updated = await prisma.comment.update({
    where: { id },
    data: { content: parsed.data.content, editedAt: new Date() },
  });

  return NextResponse.json({
    id: updated.id,
    content: updated.content,
    editedAt: updated.editedAt?.toISOString() ?? null,
  });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.comment.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Comment not found." }, { status: 404 });
  }
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { deletedCount, commentsCount } = await prisma.$transaction(
    async (tx) => {
      const beforeCount = await tx.comment.count({
        where: { postId: existing.postId },
      });
      await tx.comment.delete({ where: { id } });
      const afterCount = await tx.comment.count({
        where: { postId: existing.postId },
      });
      return {
        deletedCount: Math.max(1, beforeCount - afterCount),
        commentsCount: afterCount,
      };
    }
  );

  return NextResponse.json({
    deleted: true,
    id,
    postId: existing.postId,
    deletedCount,
    commentsCount,
  });
}
