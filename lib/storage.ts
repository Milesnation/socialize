import "server-only";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

export const UPLOADS_BUCKET = "uploads";

let cachedFiles: Files | null = null;

// Cache presigned GET URLs in memory so browsers get stable URLs they can HTTP-cache
// and `/api/bootstrap` avoids re-signing the same object keys on every request.
const PRESIGN_TTL_SECONDS = 7200; // 2 hours
const PRESIGN_CACHE_REUSE_MS = 90 * 60 * 1000; // reuse for 90 min (30 min safety margin)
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
  await files.upload(key, body, { contentType });
  const url = await files.url(key, { expiresIn: PRESIGN_TTL_SECONDS });
  presignedUrlCache.set(key, {
    url,
    freshUntil: Date.now() + PRESIGN_CACHE_REUSE_MS,
  });
  return { key, url };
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
    freshUntil: now + Math.min(PRESIGN_CACHE_REUSE_MS, Math.max(60_000, (expiresIn - 300) * 1000)),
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
}

export async function objectExists(key: string): Promise<boolean> {
  const files = getFilesClient();
  return files.exists(key);
}

/**
 * Resolves either a static public path (/images/...), external URL,
 * or a Neon Object Storage objectKey (via cached presigned GET URL).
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
    try {
      return await getPresignedReadUrl(objectKey, PRESIGN_TTL_SECONDS);
    } catch {
      return url ?? null;
    }
  }
  return url ?? null;
}
