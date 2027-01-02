import { revalidateTag } from "next/cache";
import { connection, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { loadActiveStories } from "@/lib/queries/entities";
import {
  isOwnedStorageKey,
  isSafeMediaUrl,
  readJsonBody,
} from "@/lib/security";
import { resolveStoredMediaUrl } from "@/lib/storage";

export async function GET() {
  await connection();
  try {
    const viewer = await getSessionUser();
    const stories = await loadActiveStories(viewer?.id ?? null);
    return NextResponse.json(
      { stories },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (err) {
    console.error("[GET /api/stories]", err);
    return NextResponse.json(
      { error: "Failed to load stories." },
      { status: 500 }
    );
  }
}

const STORY_TTL_MS = 24 * 60 * 60 * 1000;

const ALLOWED_GRADIENTS = new Set([
  "sunset",
  "ocean",
  "midnight",
  "emerald",
  "berry",
  "ember",
]);

const createStorySchema = z.object({
  mediaUrl: z.string().nullable().optional(),
  mediaKey: z.string().nullable().optional(),
  caption: z.string().max(280).nullable().optional(),
  bgGradient: z.string().max(32).nullable().optional(),
});

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsed = createStorySchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid story payload." },
      { status: 400 }
    );
  }

  const caption = parsed.data.caption?.trim() || null;
  const mediaUrl = parsed.data.mediaUrl?.trim() || null;
  const mediaKey = parsed.data.mediaKey?.trim() || null;
  const rawGradient = parsed.data.bgGradient?.trim() || null;
  const bgGradient =
    rawGradient && ALLOWED_GRADIENTS.has(rawGradient) ? rawGradient : "ocean";

  if (!mediaUrl && !caption) {
    return NextResponse.json(
      { error: "Add a photo or text to share a story." },
      { status: 400 }
    );
  }

  if (mediaUrl && !isSafeMediaUrl(mediaUrl)) {
    return NextResponse.json({ error: "Invalid media URL." }, { status: 400 });
  }

  if (
    mediaKey &&
    !isOwnedStorageKey(mediaKey, user.id, {
      allowedFolders: ["stories"],
    })
  ) {
    return NextResponse.json({ error: "Invalid story media key." }, { status: 403 });
  }

  const now = new Date();
  const expiresAt = new Date(now.getTime() + STORY_TTL_MS);

  const created = await prisma.story.create({
    data: {
      authorId: user.id,
      mediaUrl,
      mediaKey,
      caption,
      bgGradient: mediaUrl ? null : bgGradient,
      expiresAt,
    },
    include: {
      author: true,
    },
  });

  const [resolvedMedia, resolvedAvatar] = await Promise.all([
    resolveStoredMediaUrl(created.mediaUrl, created.mediaKey),
    resolveStoredMediaUrl(created.author.avatarUrl, created.author.avatarKey),
  ]);

  revalidateTag("public-bootstrap", "max");

  return NextResponse.json(
    {
      story: {
        id: created.id,
        authorId: created.authorId,
        author: {
          id: created.author.id,
          username: created.author.username,
          name: created.author.name,
          avatarUrl: resolvedAvatar,
          isVerified: Boolean(created.author.isVerified),
        },
        mediaUrl: resolvedMedia,
        caption: created.caption,
        bgGradient: created.bgGradient,
        createdAt: created.createdAt.toISOString(),
        expiresAt: created.expiresAt.toISOString(),
        viewsCount: 0,
        viewerHasViewed: true,
        viewers: [],
      },
    },
    { status: 201 }
  );
}
