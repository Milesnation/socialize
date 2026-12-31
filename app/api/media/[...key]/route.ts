import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { isOwnedStorageKey, isPublicMediaKey } from "@/lib/security";
import { downloadObject } from "@/lib/storage";

const SAFE_IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

function inferSafeImageContentType(key: string, fallback?: string): string {
  const baseFallback = fallback?.split(";")[0]?.trim().toLowerCase();
  if (baseFallback && SAFE_IMAGE_CONTENT_TYPES.has(baseFallback)) {
    return baseFallback;
  }
  const ext = key.split(".").pop()?.toLowerCase();
  switch (ext) {
    case "webp":
      return "image/webp";
    case "png":
      return "image/png";
    case "gif":
      return "image/gif";
    case "jpg":
    case "jpeg":
    default:
      return "image/jpeg";
  }
}

async function authorizeMediaKey(
  folder: string,
  objectKey: string
): Promise<"public" | "owner-draft" | "denied"> {
  const now = new Date();
  let isActivePublic = false;

  if (folder === "posts") {
    const ref = await prisma.postImage.findFirst({
      where: { objectKey },
      select: { id: true },
    });
    isActivePublic = Boolean(ref);
  } else if (folder === "avatars") {
    const ref = await prisma.user.findFirst({
      where: { avatarKey: objectKey },
      select: { id: true },
    });
    isActivePublic = Boolean(ref);
  } else if (folder === "banners") {
    const ref = await prisma.user.findFirst({
      where: { bannerKey: objectKey },
      select: { id: true },
    });
    isActivePublic = Boolean(ref);
  } else if (folder === "stories") {
    const story = await prisma.story.findFirst({
      where: { mediaKey: objectKey },
      select: { id: true, expiresAt: true },
    });
    if (story) {
      return story.expiresAt > now ? "public" : "denied";
    }
  }

  if (isActivePublic) {
    return "public";
  }

  // Unattached draft uploads (e.g. composer/profile preview before submit)
  // are only accessible to their authenticated uploader.
  const viewer = await getSessionUser();
  if (viewer && isOwnedStorageKey(objectKey, viewer.id)) {
    return "owner-draft";
  }

  return "denied";
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ key: string[] }> }
) {
  await connection();
  const { key: segments } = await context.params;
  if (segments.length !== 3) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const objectKey = segments.join("/");
  if (!isPublicMediaKey(objectKey)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const folder = segments[0]?.toLowerCase() ?? "";
  const access = await authorizeMediaKey(folder, objectKey);
  if (access === "denied") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const stored = await downloadObject(objectKey);
    const contentType = inferSafeImageContentType(objectKey, stored.contentType);
    const cacheControl =
      access === "public"
        ? "private, max-age=300, must-revalidate"
        : "private, no-store";

    const headers = new Headers({
      "Content-Type": contentType,
      "Cache-Control": cacheControl,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
    });
    if (typeof stored.size === "number" && stored.size > 0) {
      headers.set("Content-Length", String(stored.size));
    }

    return new Response(stored.stream(), {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("[GET /api/media]", objectKey, err);
    return NextResponse.json({ error: "Media not found" }, { status: 404 });
  }
}
