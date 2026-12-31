import { connection, NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth/session";
import { prisma } from "@/lib/prisma";
import { isOwnedStorageKey, isPublicMediaKey } from "@/lib/security";
import { downloadObject, getMediaCacheTag } from "@/lib/storage";

const SAFE_IMAGE_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const ALLOWED_WIDTHS = [96, 160, 256, 480, 800, 1200] as const;

type SharpFactory = (typeof import("sharp"))["default"];
let cachedSharp: SharpFactory | null | undefined;

async function loadSharp(): Promise<SharpFactory | null> {
  if (cachedSharp !== undefined) return cachedSharp;
  try {
    const mod = await import("sharp");
    cachedSharp = mod.default;
  } catch (err) {
    console.warn("[GET /api/media sharp unavailable]", err);
    cachedSharp = null;
  }
  return cachedSharp;
}

function snapAllowedWidth(raw: string | null): number | null {
  if (!raw) return null;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  for (const w of ALLOWED_WIDTHS) {
    if (parsed <= w) return w;
  }
  return ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1];
}

function parseQuality(raw: string | null): number {
  if (!raw) return 78;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed)) return 78;
  return Math.max(50, Math.min(85, parsed));
}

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

type MediaAuthResult =
  | {
      access: "public";
      maxEdgeSeconds: number;
      staleSeconds: number;
      immutable?: boolean;
    }
  | { access: "owner-draft" }
  | { access: "denied" };

async function authorizeMediaKey(
  folder: string,
  objectKey: string
): Promise<MediaAuthResult> {
  const now = new Date();

  if (folder === "posts") {
    const ref = await prisma.postImage.findFirst({
      where: { objectKey },
      select: { id: true },
    });
    if (ref) {
      return {
        access: "public",
        maxEdgeSeconds: 31536000,
        staleSeconds: 0,
        immutable: true,
      };
    }
  } else if (folder === "avatars") {
    const ref = await prisma.user.findFirst({
      where: { avatarKey: objectKey },
      select: { id: true },
    });
    if (ref) {
      return {
        access: "public",
        maxEdgeSeconds: 31536000,
        staleSeconds: 0,
        immutable: true,
      };
    }
  } else if (folder === "banners") {
    const ref = await prisma.user.findFirst({
      where: { bannerKey: objectKey },
      select: { id: true },
    });
    if (ref) {
      return {
        access: "public",
        maxEdgeSeconds: 31536000,
        staleSeconds: 0,
        immutable: true,
      };
    }
  } else if (folder === "stories") {
    const story = await prisma.story.findFirst({
      where: { mediaKey: objectKey },
      select: { id: true, expiresAt: true },
    });
    if (story) {
      const remainingSec = Math.floor(
        (story.expiresAt.getTime() - now.getTime()) / 1000
      );
      if (remainingSec <= 0) return { access: "denied" };
      // Clamp CDN TTL to the story's remaining 24h lifetime with zero stale grace
      return {
        access: "public",
        maxEdgeSeconds: Math.min(86400, remainingSec),
        staleSeconds: 0,
      };
    }
  }

  // Unattached draft uploads (e.g. composer/profile preview before submit)
  // are only accessible to their authenticated uploader.
  const viewer = await getSessionUser();
  if (viewer && isOwnedStorageKey(objectKey, viewer.id)) {
    return { access: "owner-draft" };
  }

  return { access: "denied" };
}

async function readStreamToBuffer(
  stream: ReadableStream<Uint8Array>
): Promise<Buffer> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function GET(
  request: Request,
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
  const authResult = await authorizeMediaKey(folder, objectKey);
  if (authResult.access === "denied") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { searchParams } = new URL(request.url);
  const targetWidth = snapAllowedWidth(searchParams.get("w"));
  const quality = parseQuality(searchParams.get("q"));
  const acceptsWebp = (request.headers.get("accept") ?? "").includes(
    "image/webp"
  );

  let stored: Awaited<ReturnType<typeof downloadObject>>;
  try {
    stored = await downloadObject(objectKey);
  } catch (err) {
    console.error("[GET /api/media download]", objectKey, err);
    return NextResponse.json({ error: "Media not found" }, { status: 404 });
  }

  let contentType = inferSafeImageContentType(objectKey, stored.contentType);
  const sharpFn =
    contentType !== "image/gif" &&
    (targetWidth !== null || (acceptsWebp && contentType !== "image/webp"))
      ? await loadSharp()
      : null;

  let body: BodyInit;
  let contentLength: number | undefined =
    typeof stored.size === "number" && stored.size > 0
      ? stored.size
      : undefined;

  if (sharpFn) {
    const inputBuffer = await readStreamToBuffer(
      stored.stream() as ReadableStream<Uint8Array>
    );
    try {
      let pipeline = sharpFn(inputBuffer, { failOn: "none" }).rotate();
      if (targetWidth) {
        pipeline = pipeline.resize({
          width: targetWidth,
          withoutEnlargement: true,
        });
      }
      const outBuffer = acceptsWebp
        ? await pipeline.webp({ quality, effort: 3 }).toBuffer()
        : await pipeline
            .jpeg({ quality, mozjpeg: true, progressive: true })
            .toBuffer();

      contentType = acceptsWebp ? "image/webp" : "image/jpeg";
      body = new Uint8Array(outBuffer);
      contentLength = outBuffer.byteLength;
    } catch (transformErr) {
      console.warn("[GET /api/media sharp fallback]", objectKey, transformErr);
      body = new Uint8Array(inputBuffer);
      contentLength = inputBuffer.byteLength;
    }
  } else {
    body = stored.stream();
  }

  const headers = new Headers({
    "Content-Type": contentType,
    "Content-Security-Policy": "default-src 'none'; sandbox",
    "X-Content-Type-Options": "nosniff",
    Vary: "Accept",
  });

  if (authResult.access === "public") {
    headers.set("Vercel-Cache-Tag", getMediaCacheTag(objectKey));

    if (authResult.immutable) {
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
      headers.set(
        "Vercel-CDN-Cache-Control",
        "public, s-maxage=31536000, immutable"
      );
    } else {
      const browserMaxAge = Math.min(3600, authResult.maxEdgeSeconds);
      const swrPart =
        authResult.staleSeconds > 0
          ? `, stale-while-revalidate=${authResult.staleSeconds}`
          : "";
      headers.set(
        "Cache-Control",
        `public, max-age=${browserMaxAge}${swrPart}`
      );
      headers.set(
        "Vercel-CDN-Cache-Control",
        `public, s-maxage=${authResult.maxEdgeSeconds}${swrPart}`
      );
    }
  } else {
    headers.set("Cache-Control", "private, no-store");
  }

  if (typeof contentLength === "number" && contentLength > 0) {
    headers.set("Content-Length", String(contentLength));
  }

  return new Response(body, {
    status: 200,
    headers,
  });
}
