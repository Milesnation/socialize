import { revalidateTag } from "next/cache";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadPostsPage } from "@/lib/queries/entities";
import {
  isOwnedStorageKey,
  isSafeMediaUrl,
  readJsonBody,
} from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const rawLimit = Number.parseInt(searchParams.get("limit") ?? "20", 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(50, rawLimit))
      : 20;
    const authorId = searchParams.get("authorId");
    const bookmarked = searchParams.get("bookmarked") === "1";

    const viewer = await getSessionUser();
    if (bookmarked && !viewer) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const page = await loadPostsPage({
      viewerId: viewer?.id ?? null,
      cursor: cursor || null,
      limit,
      authorId: authorId || null,
      bookmarked,
    });

    return NextResponse.json(page, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (err) {
    console.error("[GET /api/posts]", err);
    return NextResponse.json(
      { error: "Failed to load posts." },
      { status: 500 }
    );
  }
}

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

  const [resolvedImages, avatarUrl] = await Promise.all([
    Promise.all(
      created.images.map(async (img) => ({
        id: img.id,
        url: (await resolveStoredMediaUrl(img.url, img.objectKey)) ?? img.url,
        fileKey: img.objectKey,
        order: img.order,
        alt: img.alt ?? undefined,
      }))
    ),
    resolveStoredMediaUrl(created.author.avatarUrl, created.author.avatarKey),
  ]);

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
          isVerified: Boolean(created.author.isVerified),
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
