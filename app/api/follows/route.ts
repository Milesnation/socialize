import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { readJsonBody } from "@/lib/security";

const followSchema = z.object({
  targetUserId: z.string().min(1),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = followSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid target user." }, { status: 400 });
  }

  const { targetUserId } = parsed.data;
  if (targetUserId === user.id) {
    return NextResponse.json(
      { error: "You cannot follow yourself." },
      { status: 400 }
    );
  }

  const existing = await prisma.follow.findUnique({
    where: {
      followerId_followingId: {
        followerId: user.id,
        followingId: targetUserId,
      },
    },
  });

  if (existing) {
    await prisma.follow.delete({
      where: {
        followerId_followingId: {
          followerId: user.id,
          followingId: targetUserId,
        },
      },
    });
    await prisma.notification.deleteMany({
      where: {
        actorId: user.id,
        recipientId: targetUserId,
        type: "FOLLOW",
      },
    });
    return NextResponse.json({ following: false });
  }

  await prisma.follow.create({
    data: { followerId: user.id, followingId: targetUserId },
  });
  await prisma.notification.create({
    data: {
      actorId: user.id,
      recipientId: targetUserId,
      type: "FOLLOW",
    },
  });
  return NextResponse.json({ following: true });
}
