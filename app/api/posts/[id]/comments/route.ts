import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadCommentsForPost } from "@/lib/queries/entities";
import { readJsonBody } from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  try {
    const { id: postId } = await context.params;
    const comments = await loadCommentsForPost(postId);
    return NextResponse.json(
      { comments },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/posts/[id]/comments]", err);
    return NextResponse.json(
      { error: "Failed to load comments." },
      { status: 500 }
    );
  }
}

const commentSchema = z.object({
  content: z.string().trim().min(1).max(300),
  parentId: z.string().min(1).nullable().optional(),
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

  let resolvedParentId: string | null = null;
  let parentAuthorId: string | null = null;
  if (parsed.data.parentId) {
    const parent = await prisma.comment.findUnique({
      where: { id: parsed.data.parentId },
      select: { id: true, postId: true, parentId: true, authorId: true },
    });
    if (!parent || parent.postId !== postId) {
      return NextResponse.json(
        { error: "Parent comment not found." },
        { status: 404 }
      );
    }
    // Keep threads 1 level deep so mobile stays clean and readable
    resolvedParentId = parent.parentId ?? parent.id;
    parentAuthorId = parent.authorId;
  }

  const created = await prisma.comment.create({
    data: {
      postId,
      authorId: user.id,
      parentId: resolvedParentId,
      content: parsed.data.content,
    },
    include: { author: true },
  });

  const recipients = new Set<string>();
  if (post.authorId !== user.id) recipients.add(post.authorId);
  if (parentAuthorId && parentAuthorId !== user.id) {
    recipients.add(parentAuthorId);
  }

  if (recipients.size > 0) {
    await prisma.notification.createMany({
      data: Array.from(recipients).map((recipientId) => ({
        actorId: user.id,
        recipientId,
        postId,
        commentId: created.id,
        type: "COMMENT",
      })),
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
        parentId: created.parentId,
        author: {
          id: created.author.id,
          username: created.author.username,
          name: created.author.name,
          avatarUrl,
          isVerified: Boolean(created.author.isVerified),
        },
        content: created.content,
        reactions: [],
        createdAt: created.createdAt.toISOString(),
        editedAt: null,
      },
    },
    { status: 201 }
  );
}
