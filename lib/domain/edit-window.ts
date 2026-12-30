export const EDIT_WINDOW_MS = 60 * 60 * 1000; // 1 hour

export function isWithinEditWindow(
  createdAt: Date | string,
  now: Date = new Date()
): boolean {
  const createdTime =
    typeof createdAt === "string" ? new Date(createdAt).getTime() : createdAt.getTime();
  const elapsed = now.getTime() - createdTime;
  return elapsed >= 0 && elapsed <= EDIT_WINDOW_MS;
}

export function getRemainingEditMs(
  createdAt: Date | string,
  now: Date = new Date()
): number {
  const createdTime =
    typeof createdAt === "string" ? new Date(createdAt).getTime() : createdAt.getTime();
  const remaining = EDIT_WINDOW_MS - (now.getTime() - createdTime);
  return Math.max(0, remaining);
}

export function formatRemainingEditTime(remainingMs: number): string {
  if (remainingMs <= 0) return "Expired";
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  if (minutes >= 1) {
    return `${minutes}m ${seconds.toString().padStart(2, "0")}s left`;
  }
  return `${seconds}s left`;
}
