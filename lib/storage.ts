import "server-only";
import { Files } from "files-sdk";
import { neon } from "files-sdk/neon";

export const UPLOADS_BUCKET = "uploads";

let cachedFiles: Files | null = null;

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
  const url = await files.url(key, { expiresIn: 3600 });
  return { key, url };
}

export async function getPresignedReadUrl(
  key: string,
  expiresIn = 3600
): Promise<string> {
  const files = getFilesClient();
  return files.url(key, { expiresIn });
}

export async function deleteObject(key: string): Promise<void> {
  if (!key || key.startsWith("mock_") || key.startsWith("seed_")) return;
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
 * or a Neon Object Storage objectKey (via presigned GET URL).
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
      return await getPresignedReadUrl(objectKey, 3600);
    } catch {
      return url ?? null;
    }
  }
  return url ?? null;
}
