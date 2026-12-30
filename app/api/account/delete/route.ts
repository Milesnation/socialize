import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { deleteObject } from "@/lib/storage";

export async function POST() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [postImages, messageMedia] = await Promise.all([
    prisma.postImage.findMany({
      where: { post: { authorId: user.id } },
      select: { objectKey: true },
    }),
    prisma.message.findMany({
      where: { senderId: user.id, mediaKey: { not: null } },
      select: { mediaKey: true },
    }),
  ]);

  const keysToDelete: string[] = [];
  if (user.avatarKey) keysToDelete.push(user.avatarKey);
  if (user.bannerKey) keysToDelete.push(user.bannerKey);
  for (const img of postImages) keysToDelete.push(img.objectKey);
  for (const msg of messageMedia) {
    if (msg.mediaKey) keysToDelete.push(msg.mediaKey);
  }

  await Promise.all(keysToDelete.map((k) => deleteObject(k)));
  await prisma.user.delete({ where: { id: user.id } });

  return NextResponse.json({
    deleted: true,
    cleanedObjects: keysToDelete.length,
  });
}
