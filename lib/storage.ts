import "server-only";
import { dangerouslyDeleteByTag } from "@vercel/functions";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";
import { isPublicMediaKey } from "@/lib/security";

export const UPLOADS_BUCKET = "uploads";

export function getMediaCacheTag(key: string): string {
  return `media_${key.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
}

let cachedFiles: Files | null = null;

// Cache presigned GET URLs for private objects (DMs & voice notes) so
// browsers get stable URLs within a warm lambda.
const PRESIGN_TTL_SECONDS = 7200; // 2 hours
const PRESIGN_CACHE_REUSE_MS = 90 * 60 * 1000;
const MAX_CACHE_ENTRIES = 1000;

const presignedUrlCache = new Map<string, { url: string; freshUntil: number }>();

function getFilesClient(): Files {
  if (!cachedFiles) {
    cachedFiles = new Files({
      adapter: neon({ bucket: UPLOADS_BUCKET }),
    });
  }
  return cachedFiles;
}

export async function uploadObject(
  key: string,
  body: Buffer | Uint8Array | Blob | File | string,
  contentType: string
): Promise<{ key: string; url: string }> {
  const files = getFilesClient();
  const isPublic = isPublicMediaKey(key);

  await files.upload(key, body, { contentType });

  if (isPublic) {
    return { key, url: `/api/media/${key}` };
  }

  const url = await files.url(key, { expiresIn: PRESIGN_TTL_SECONDS });
  presignedUrlCache.set(key, {
    url,
    freshUntil: Date.now() + PRESIGN_CACHE_REUSE_MS,
  });
  return { key, url };
}

export async function downloadObject(key: string) {
  const files = getFilesClient();
  return files.download(key, { as: "stream" });
}

export async function getPresignedReadUrl(
  key: string,
  expiresIn = PRESIGN_TTL_SECONDS
): Promise<string> {
  const now = Date.now();
  const cached = presignedUrlCache.get(key);
  if (cached && cached.freshUntil > now) {
    return cached.url;
  }

  const files = getFilesClient();
  const url = await files.url(key, { expiresIn });

  if (presignedUrlCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = presignedUrlCache.keys().next().value;
    if (oldestKey) presignedUrlCache.delete(oldestKey);
  }
  presignedUrlCache.set(key, {
    url,
    freshUntil:
      now +
      Math.min(
        PRESIGN_CACHE_REUSE_MS,
        Math.max(60_000, (expiresIn - 300) * 1000)
      ),
  });

  return url;
}

export async function deleteObject(key: string): Promise<void> {
  if (!key || key.startsWith("mock_") || key.startsWith("seed_")) return;
  presignedUrlCache.delete(key);
  try {
    const files = getFilesClient();
    await files.delete(key);
  } catch (err) {
    console.error("[storage deleteObject failed]", key, err);
  }
  if (isPublicMediaKey(key)) {
    try {
      await Promise.resolve(dangerouslyDeleteByTag(getMediaCacheTag(key)));
    } catch {
      // ignore if purge API unavailable outside Vercel runtime
    }
  }
}

export async function objectExists(key: string): Promise<boolean> {
  const files = getFilesClient();
  return files.exists(key);
}

/**
 * Resolves either a static public path (/images/...), an immutable CDN-cached
 * `/api/media/<key>` URL for public uploads (posts/avatars/banners/stories),
 * or a presigned GET URL for private uploads (DMs & voice notes).
 */
export async function resolveStoredMediaUrl(
  url: string | null | undefined,
  objectKey?: string | null
): Promise<string | null> {
  if (
    objectKey &&
    !objectKey.startsWith("seed_") &&
    !objectKey.startsWith("mock_")
  ) {
    if (isPublicMediaKey(objectKey)) {
      return `/api/media/${objectKey}`;
    }
    try {
      return await getPresignedReadUrl(objectKey, PRESIGN_TTL_SECONDS);
    } catch {
      return url ?? null;
    }
  }
  return url ?? null;
}
