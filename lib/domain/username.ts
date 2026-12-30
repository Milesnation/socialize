export const RESERVED_USERNAMES = new Set([
  "settings",
  "notifications",
  "search",
  "auth",
  "api",
  "post",
  "posts",
  "profile",
  "profiles",
  "bookmarks",
  "explore",
  "home",
  "admin",
  "support",
  "help",
  "about",
  "privacy",
  "terms",
]);

export const USERNAME_REGEX = /^[a-z0-9_]{3,30}$/;

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 30);
}

export function validateUsername(username: string): { valid: boolean; error?: string } {
  const normalized = username.trim().toLowerCase();
  if (normalized.length < 3 || normalized.length > 30) {
    return { valid: false, error: "Username must be between 3 and 30 characters." };
  }
  if (!USERNAME_REGEX.test(normalized)) {
    return {
      valid: false,
      error: "Use only lowercase letters, numbers, and underscores.",
    };
  }
  if (RESERVED_USERNAMES.has(normalized)) {
    return { valid: false, error: "That username is reserved." };
  }
  return { valid: true };
}
