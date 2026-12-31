import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/storage";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.story.findUnique({
    where: { id },
    select: { id: true, authorId: true, mediaKey: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Story not found." }, { status: 404 });
  }
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.story.delete({ where: { id } });
  if (existing.mediaKey) {
    await deleteObject(existing.mediaKey);
  }
  revalidateTag("public-bootstrap", "max");

  return NextResponse.json({ deleted: true, id });
}
