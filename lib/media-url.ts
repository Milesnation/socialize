export type OptimizedImageWidth = 96 | 160 | 256 | 480 | 800 | 1200;

/**
 * Appends discrete width & quality query params for `/api/media/*` URLs so
 * the media route resizes with sharp to compact WebP and caches each size at
 * Vercel's global Edge CDN.
 */
export function getOptimizedMediaUrl(
  url: string | null | undefined,
  width: OptimizedImageWidth,
  quality = 78
): string | null {
  if (!url) return null;
  if (!url.startsWith("/api/media/")) return url;
  if (url.includes("?w=") || url.includes("&w=")) return url;
  const sep = url.includes("?") ? "&" : "?";
  return `${url}${sep}w=${width}&q=${quality}`;
}
