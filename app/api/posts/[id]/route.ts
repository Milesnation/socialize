import { revalidateTag } from "next/cache";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { isWithinEditWindow } from "@/lib/domain/edit-window";
import { prisma } from "@/lib/prisma";
import { loadCommentsForPost, loadPostById } from "@/lib/queries/entities";
import {
  isOwnedStorageKey,
  isSafeMediaUrl,
  readJsonBody,
} from "@/lib/security";
import { deleteObject, resolveStoredMediaUrl } from "@/lib/storage";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const includeComments = searchParams.get("includeComments") !== "0";

    const viewer = await getSessionUser();
    const [post, comments] = await Promise.all([
      loadPostById(id, viewer?.id ?? null),
      includeComments ? loadCommentsForPost(id) : Promise.resolve(undefined),
    ]);

    if (!post) {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }

    return NextResponse.json(
      includeComments ? { post, comments } : { post },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/posts/[id]]", err);
    return NextResponse.json(
      { error: "Failed to load post." },
      { status: 500 }
    );
  }
}

const updatePostSchema = z.object({
  content: z.string().max(500).optional().default(""),
  images: z
    .array(
      z.object({
        id: z.string().optional(),
        url: z.string().min(1),
        fileKey: z.string().min(1),
        alt: z.string().max(200).optional(),
      })
    )
    .max(4)
    .optional()
    .default([]),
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
  const existing = await prisma.post.findUnique({
    where: { id },
    include: { images: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isWithinEditWindow(existing.createdAt)) {
    return NextResponse.json(
      { error: "The 1-hour edit window has expired for this post." },
      { status: 403 }
    );
  }

  const parsed = updatePostSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid post update." },
      { status: 400 }
    );
  }

  const existingKeys = new Set(existing.images.map((i) => i.objectKey));
  for (const img of parsed.data.images) {
    if (!isSafeMediaUrl(img.url)) {
      return NextResponse.json({ error: "Invalid image URL." }, { status: 400 });
    }
    if (
      !existingKeys.has(img.fileKey) &&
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
      { error: "A post must contain text or at least one image." },
      { status: 400 }
    );
  }

  const keptKeys = new Set(parsed.data.images.map((i) => i.fileKey));
  const removedKeys = existing.images
    .map((img) => img.objectKey)
    .filter((key) => !keptKeys.has(key));

  const updated = await prisma.post.update({
    where: { id },
    data: {
      content: trimmed || null,
      editedAt: new Date(),
      images: {
        deleteMany: {},
        create: parsed.data.images.map((img, idx) => ({
          url: img.url,
          objectKey: img.fileKey,
          order: idx,
          alt: img.alt ?? null,
        })),
      },
    },
    include: { images: { orderBy: { order: "asc" } } },
  });

  await Promise.all(removedKeys.map((key) => deleteObject(key)));
  revalidateTag("public-bootstrap", "max");

  const resolvedImages = await Promise.all(
    updated.images.map(async (img) => ({
      id: img.id,
      url: (await resolveStoredMediaUrl(img.url, img.objectKey)) ?? img.url,
      fileKey: img.objectKey,
      order: img.order,
      alt: img.alt ?? undefined,
    }))
  );

  return NextResponse.json({
    id: updated.id,
    content: updated.content,
    editedAt: updated.editedAt?.toISOString() ?? null,
    images: resolvedImages,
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
  const existing = await prisma.post.findUnique({
    where: { id },
    include: { images: true },
  });

  if (!existing) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  if (existing.authorId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  await prisma.post.delete({ where: { id } });
  await Promise.all(existing.images.map((img) => deleteObject(img.objectKey)));
  revalidateTag("public-bootstrap", "max");

  return NextResponse.json({ deleted: true, id });
}
