import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const engageSchema = z.object({
  action: z.enum(["like", "repost", "bookmark"]),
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
  const parsed = engageSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action." }, { status: 400 });
  }

  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { id: true, authorId: true },
  });
  if (!post) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const { action } = parsed.data;

  if (action === "like") {
    const existing = await prisma.like.findUnique({
      where: { userId_postId: { userId: user.id, postId } },
    });
    if (existing) {
      await prisma.like.delete({ where: { id: existing.id } });
      await prisma.notification.deleteMany({
        where: {
          actorId: user.id,
          recipientId: post.authorId,
          postId,
          type: "LIKE",
        },
      });
      return NextResponse.json({ active: false });
    }
    await prisma.like.create({ data: { userId: user.id, postId } });
    if (post.authorId !== user.id) {
      await prisma.notification.create({
        data: {
          actorId: user.id,
          recipientId: post.authorId,
          postId,
          type: "LIKE",
        },
      });
    }
    return NextResponse.json({ active: true });
  }

  if (action === "repost") {
    const existing = await prisma.repost.findUnique({
      where: { userId_postId: { userId: user.id, postId } },
    });
    if (existing) {
      await prisma.repost.delete({ where: { id: existing.id } });
      await prisma.notification.deleteMany({
        where: {
          actorId: user.id,
          recipientId: post.authorId,
          postId,
          type: "REPOST",
        },
      });
      return NextResponse.json({ active: false });
    }
    await prisma.repost.create({ data: { userId: user.id, postId } });
    if (post.authorId !== user.id) {
      await prisma.notification.create({
        data: {
          actorId: user.id,
          recipientId: post.authorId,
          postId,
          type: "REPOST",
        },
      });
    }
    return NextResponse.json({ active: true });
  }

  // bookmark
  const existing = await prisma.bookmark.findUnique({
    where: { userId_postId: { userId: user.id, postId } },
  });
  if (existing) {
    await prisma.bookmark.delete({ where: { id: existing.id } });
    return NextResponse.json({ active: false });
  }
  await prisma.bookmark.create({ data: { userId: user.id, postId } });
  return NextResponse.json({ active: true });
}
