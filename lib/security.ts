import "server-only";

export const ALLOWED_UPLOAD_FOLDERS = new Set([
  "posts",
  "avatars",
  "banners",
  "messages",
  "stories",
  "voice",
  "verifications",
]);

const SAFE_OBJECT_KEY_RE =
  /^(posts|avatars|banners|messages|stories|voice|verifications)\/([a-zA-Z0-9_-]{1,64})\/([a-f0-9-]{8,64})\.(jpg|jpeg|png|webp|gif|webm|m4a|ogg|mp3|wav)$/i;

const PUBLIC_MEDIA_KEY_RE =
  /^(posts|avatars|banners|stories)\/([a-zA-Z0-9_-]{1,64})\/([a-f0-9-]{8,64})\.(jpg|jpeg|png|webp|gif)$/i;

const SEED_OBJECT_KEY_RE = /^seed_[a-zA-Z0-9_-]{1,80}$/;

export function isValidUploadFolder(folder: string): boolean {
  return ALLOWED_UPLOAD_FOLDERS.has(folder);
}

/**
 * Public image keys served through the immutable Edge-cached `/api/media/*` route.
 * Explicitly excludes private `messages/` and `voice/` folders.
 */
export function isPublicMediaKey(key: string): boolean {
  if (!key || key.includes("..") || key.includes("\\")) return false;
  return PUBLIC_MEDIA_KEY_RE.test(key);
}

/**
 * Verifies that a Neon Object Storage key belongs to the requesting user
 * and contains no path traversal segments.
 */
export function isOwnedStorageKey(
  key: string,
  userId: string,
  options?: { allowSeed?: boolean; allowedFolders?: readonly string[] }
): boolean {
  if (!key || key.includes("..") || key.includes("\\")) return false;
  if (options?.allowSeed && SEED_OBJECT_KEY_RE.test(key)) return true;

  const match = SAFE_OBJECT_KEY_RE.exec(key);
  if (!match) return false;
  const [, folder, ownerId] = match;
  if (ownerId !== userId) return false;
  if (options?.allowedFolders && !options.allowedFolders.includes(folder)) {
    return false;
  }
  return true;
}

/**
 * Allows only https://, http://, local /images/, or public /api/media/ paths.
 * Blocks javascript:, data:, vbscript:, //, and path traversal.
 */
export function isSafeMediaUrl(url: string | null | undefined): boolean {
  if (!url) return true;
  if (
    (url.startsWith("/images/") || url.startsWith("/api/media/")) &&
    !url.includes("..")
  ) {
    return true;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Validates external user-provided URLs (e.g. profile website) strictly to http/https.
 */
export function isSafeExternalUrl(url: string): boolean {
  if (!url) return true;
  try {
    const parsed = new URL(url);
    return (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Verifies leading magic bytes for uploaded images to prevent MIME spoofing.
 */
export function verifyImageMagicBytes(
  bytes: Uint8Array,
  mime: string
): boolean {
  if (bytes.length < 12) return false;
  switch (mime) {
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/png":
      return (
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47
      );
    case "image/gif":
      return (
        bytes[0] === 0x47 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x38
      );
    case "image/webp":
      return (
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      );
    default:
      return false;
  }
}

/**
 * Safely reads a JSON request body without throwing on malformed payloads.
 */
export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
