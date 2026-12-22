const DAY = 86400_000;
const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);

/** Whole calendar days between two times. Rounded, as days with a clock change are 23 or 25 hours. */
const daysBetween = (t: number, now: number) => Math.round((midnight(now) - midnight(t)) / DAY);

/** When something was last changed: "2 h ago", "yesterday", "12 Dec". */
export function changedAt(t: number, now = Date.now()): string {
  const s = Math.round((now - t) / 1000);
  const days = daysBetween(t, now);
  if (days === 1) return "yesterday";
  if (days > 1) {
    const sameYear = new Date(t).getFullYear() === new Date(now).getFullYear();
    return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: sameYear ? undefined : "numeric" });
  }
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

/** "today", "yesterday", "3 days ago". */
export function daysAgo(t: number, now = Date.now()): string {
  return new Intl.RelativeTimeFormat("en", { numeric: "auto" }).format(-daysBetween(t, now), "day");
}
