import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

const commentSchema = z.object({
  content: z.string().trim().min(1).max(300),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: postId } = await context.params;
  const parsed = commentSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Comments must be between 1 and 300 characters." },
      { status: 400 }
    );
  }

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const created = await prisma.comment.create({
    data: {
      postId,
      authorId: user.id,
      content: parsed.data.content,
    },
    include: { author: true },
  });

  if (post.authorId !== user.id) {
    await prisma.notification.create({
      data: {
        actorId: user.id,
        recipientId: post.authorId,
        postId,
        commentId: created.id,
        type: "COMMENT",
      },
    });
  }

  const avatarUrl = await resolveStoredMediaUrl(
    created.author.avatarUrl,
    created.author.avatarKey
  );

  return NextResponse.json(
    {
      comment: {
        id: created.id,
        postId: created.postId,
        authorId: created.authorId,
        author: {
          id: created.author.id,
          username: created.author.username,
          name: created.author.name,
          avatarUrl,
        },
        content: created.content,
        createdAt: created.createdAt.toISOString(),
        editedAt: null,
      },
    },
    { status: 201 }
  );
}
