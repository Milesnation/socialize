import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import {
  isOwnedStorageKey,
  isSafeMediaUrl,
  readJsonBody,
} from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

const createPostSchema = z.object({
  content: z.string().max(500).optional().default(""),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        fileKey: z.string().min(1),
        alt: z.string().max(200).optional(),
      })
    )
    .max(4)
    .optional()
    .default([]),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = createPostSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid post input." },
      { status: 400 }
    );
  }

  for (const img of parsed.data.images) {
    if (!isSafeMediaUrl(img.url)) {
      return NextResponse.json({ error: "Invalid image URL." }, { status: 400 });
    }
    if (
      !isOwnedStorageKey(img.fileKey, user.id, {
        allowSeed: true,
        allowedFolders: ["posts"],
      })
    ) {
      return NextResponse.json({ error: "Invalid image key." }, { status: 403 });
    }
  }

  const trimmed = parsed.data.content.trim();
  if (!trimmed && parsed.data.images.length === 0) {
    return NextResponse.json(
      { error: "Add text or at least one image to publish." },
      { status: 400 }
    );
  }

  const created = await prisma.post.create({
    data: {
      authorId: user.id,
      content: trimmed || null,
      images: {
        create: parsed.data.images.map((img, idx) => ({
          url: img.url,
          objectKey: img.fileKey,
          order: idx,
          alt: img.alt ?? null,
        })),
      },
    },
    include: {
      author: true,
      images: { orderBy: { order: "asc" } },
    },
  });

  const resolvedImages = await Promise.all(
    created.images.map(async (img) => ({
      id: img.id,
      url: (await resolveStoredMediaUrl(img.url, img.objectKey)) ?? img.url,
      fileKey: img.objectKey,
      order: img.order,
      alt: img.alt ?? undefined,
    }))
  );

  const avatarUrl = await resolveStoredMediaUrl(
    created.author.avatarUrl,
    created.author.avatarKey
  );

  revalidateTag("public-bootstrap", "max");

  return NextResponse.json(
    {
      post: {
        id: created.id,
        authorId: created.authorId,
        author: {
          id: created.author.id,
          username: created.author.username,
          name: created.author.name,
          avatarUrl,
          location: created.author.location,
        },
        content: created.content,
        images: resolvedImages,
        createdAt: created.createdAt.toISOString(),
        editedAt: null,
        likesCount: 0,
        commentsCount: 0,
        repostsCount: 0,
        viewerHasLiked: false,
        viewerHasReposted: false,
        viewerHasBookmarked: false,
      },
    },
    { status: 201 }
  );
}
