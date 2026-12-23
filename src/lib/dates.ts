/** Pure date helpers — no React, no DOM, no localStorage. */

export function toISODate(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const date = typeof d === 'string' ? new Date(d) : d;
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().slice(0, 10);
}

/** Month key like "2026-12" — used for monthly goals and bar charts. */
export function monthKey(d: Date | string): string {
  const date = typeof d === 'string' ? new Date(d) : d;
  return date.toISOString().slice(0, 7);
}

/** Whole days from `from` to `to` (ISO date strings compare lexicographically). */
export function daysBetween(from: string, to: string): number {
  const a = new Date(`${from}T00:00:00Z`).getTime();
  const b = new Date(`${to}T00:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.floor((b - a) / 86_400_000);
}

export function isOverdue(dueDate: string | null | undefined, today = new Date()): boolean {
  if (!dueDate) return false;
  const due = dueDate.slice(0, 10);
  return daysBetween(today.toISOString().slice(0, 10), due) < 0;
}

/**
 * A due date within `withinDays` (inclusive) of today counts as "due soon".
 * Only future dates — overdue ones are surfaced separately.
 */
export function isDueSoon(
  dueDate: string | null | undefined,
  withinDays = 3,
  today = new Date()
): boolean {
  if (!dueDate) return false;
  const diff = daysBetween(today.toISOString().slice(0, 10), dueDate.slice(0, 10));
  return diff >= 0 && diff <= withinDays;
}

/** Whole months spanned by an ISO date range, oldest first, ending this month. */
export function monthsBack(n: number, from = new Date()): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() - i, 1));
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}
