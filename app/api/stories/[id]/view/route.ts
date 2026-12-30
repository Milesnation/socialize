import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const story = await prisma.story.findUnique({
    where: { id },
    select: { id: true, authorId: true, expiresAt: true },
  });

  if (!story || story.expiresAt <= new Date()) {
    return NextResponse.json({ error: "Story not found." }, { status: 404 });
  }

  // Don't record self-views in the viewer list
  if (story.authorId !== user.id) {
    await prisma.storyView.upsert({
      where: {
        storyId_viewerId: { storyId: id, viewerId: user.id },
      },
      update: {},
      create: {
        storyId: id,
        viewerId: user.id,
      },
    });
  }

  return NextResponse.json({ viewed: true });
}
