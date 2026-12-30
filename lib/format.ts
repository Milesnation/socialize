import { format } from "date-fns";

export function formatCompactNumber(num: number): string {
  if (num < 1000) return String(num);
  if (num < 1_000_000) {
    const val = num / 1000;
    return val >= 100 ? `${Math.round(val)}k` : `${val.toFixed(1).replace(/\.0$/, "")}k`;
  }
  const val = num / 1_000_000;
  return `${val.toFixed(1).replace(/\.0$/, "")}M`;
}

export function formatPostTimestamp(iso: string, nowMs: number): string {
  const date = new Date(iso);
  const diffMs = Math.max(0, nowMs - date.getTime());
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);

  if (diffSec < 60) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  if (diffHr < 24) return `${diffHr}h ago`;
  return format(date, "d MMM 'at' h:mm a");
}

export function formatJoinedDate(iso: string): string {
  return format(new Date(iso), "MMMM yyyy");
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
