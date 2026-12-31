const dayMonthFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

const monthYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
});

export function formatCompactNumber(num: number): string {
  if (num < 1000) return String(num);
  if (num < 1_000_000) {
    const val = num / 1000;
    return val >= 100
      ? `${Math.round(val)}k`
      : `${val.toFixed(1).replace(/\.0$/, "")}k`;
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
  return `${dayMonthFormatter.format(date)} at ${timeFormatter.format(date)}`;
}

export function formatJoinedDate(iso: string): string {
  return monthYearFormatter.format(new Date(iso));
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}
