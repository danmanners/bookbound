/**
 * Pure statistics — the Stats screen is a thin render of these.
 * No React, no DOM, no localStorage.
 */
import type { Book, Settings } from './model';
import { monthKey, monthsBack } from './dates';

/** Books finished per month for the last `n` months (oldest first). */
export function readsPerMonth(books: Book[], n = 6, from = new Date()): Array<{ month: string; count: number }> {
  const keys = monthsBack(n, from);
  return keys.map((month) => ({
    month,
    count: books.filter((b) => b.finishedAt && monthKey(b.finishedAt) === month).length
  }));
}

/** Pages finished per month for the last `n` months. */
export function pagesPerMonth(books: Book[], n = 6, from = new Date()): Array<{ month: string; pages: number }> {
  const keys = monthsBack(n, from);
  return keys.map((month) => ({
    month,
    pages: books.reduce((sum, b) => {
      if (!b.finishedAt || monthKey(b.finishedAt) !== month) return sum;
      return sum + (b.pages || 0);
    }, 0)
  }));
}

/** Genre distribution — books per genre, sorted by count desc. */
export function genreMix(books: Book[]): Array<{ genre: string; count: number; total: number }> {
  const counts = new Map<string, number>();
  for (const b of books) counts.set(b.genre, (counts.get(b.genre) ?? 0) + 1);
  const total = books.length || 1;
  return [...counts.entries()]
    .map(([genre, count]) => ({ genre, count, total }))
    .sort((a, b) => b.count - a.count || a.genre.localeCompare(b.genre));
}

/** Books per rating band 1–5 (null ratings excluded). */
export function ratingHistogram(books: Book[]): Array<{ rating: number; count: number }> {
  const counts = [0, 0, 0, 0, 0];
  for (const b of books) {
    if (b.rating == null) continue;
    const i = Math.max(1, Math.min(5, Math.round(b.rating))) - 1;
    counts[i]++;
  }
  return counts.map((count, i) => ({ rating: i + 1, count }));
}

/** Trope counts across the whole collection, sorted by count desc. */
export function tropeCounts(books: Book[]): Array<{ trope: string; count: number }> {
  const counts = new Map<string, number>();
  for (const b of books) for (const t of b.tropes) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()].map(([trope, count]) => ({ trope, count })).sort((a, b) => b.count - a.count || a.trope.localeCompare(b.trope));
}

/** Spice distribution across romance books (spice != null). */
export function spiceDistribution(books: Book[]): Array<{ level: number; count: number }> {
  const counts = [0, 0, 0, 0, 0];
  for (const b of books) {
    if (b.spice == null) continue;
    const i = Math.max(1, Math.min(5, b.spice)) - 1;
    counts[i]++;
  }
  return counts.map((count, i) => ({ level: i + 1, count }));
}

/** Prose: how many romance books in the collection? */
export function romanceCount(books: Book[]): number {
  return books.filter((b) => b.spice != null).length;
}

/**
 * Reading streak — consecutive days ending today (or yesterday) with at
 * least one book started or finished.
 * Returns the current streak in days.
 */
export function readingStreak(books: Book[], today = new Date()): number {
  const daySet = new Set<string>();
  for (const b of books) {
    if (b.startedAt) daySet.add(b.startedAt.slice(0, 10));
    if (b.finishedAt) daySet.add(b.finishedAt.slice(0, 10));
  }
  const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  // allow streak to start today or yesterday
  const todayKey = d.toISOString().slice(0, 10);
  if (!daySet.has(todayKey)) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (!daySet.has(d.toISOString().slice(0, 10))) return 0;
  }
  let streak = 0;
  while (true) {
    const key = d.toISOString().slice(0, 10);
    if (!daySet.has(key)) break;
    streak++;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return streak;
}

/** Goal progress for the current month — books finished vs. target and pages finished vs. target. */
export function goalProgress(books: Book[], settings: Settings, from = new Date()) {
  const thisMonth = monthKey(from);
  const finishedThisMonth = books.filter((b) => b.finishedAt && monthKey(b.finishedAt) === thisMonth);
  const pages = finishedThisMonth.reduce((sum, b) => sum + (b.pages || 0), 0);
  return {
    books: finishedThisMonth.length,
    goalBooks: Math.max(0, settings.goalBooksPerMonth),
    pages,
    goalPages: Math.max(0, settings.goalPagesPerMonth)
  };
}

/** Average rating across rated books (null if none). */
export function averageRating(books: Book[]): number | null {
  const rated = books.filter((b) => b.rating != null);
  if (rated.length === 0) return null;
  return rated.reduce((sum, b) => sum + (b.rating ?? 0), 0) / rated.length;
}
