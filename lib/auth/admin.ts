import "server-only";

const FOUNDER_EMAILS = new Set(["balamichael23@gmail.com"]);
const FOUNDER_USERNAMES = new Set(["milesnation"]);

function getEnvAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Checks whether a database user has admin privileges.
 * Grants access if `user.isAdmin` is true, or if the user matches
 * the founder account or `ADMIN_EMAILS` env var.
 */
export function isAdminUser(
  user:
    | {
        email?: string | null;
        username?: string | null;
        isAdmin?: boolean | null;
      }
    | null
    | undefined
): boolean {
  if (!user) return false;
  if (user.isAdmin) return true;
  const email = user.email?.trim().toLowerCase();
  if (email && (FOUNDER_EMAILS.has(email) || getEnvAdminEmails().has(email))) {
    return true;
  }
  const username = user.username?.trim().toLowerCase();
  if (username && FOUNDER_USERNAMES.has(username)) {
    return true;
  }
  return false;
}
