import { describe, expect, it } from 'vitest';
import { readsPerMonth, genreMix, ratingHistogram, tropeCounts, spiceDistribution, readingStreak, goalProgress, averageRating } from './stats';
import type { Book } from './model';

function book(partial: Partial<Book>): Book {
  return {
    id: partial.id ?? `b_${Math.random().toString(36).slice(2, 8)}`,
    title: partial.title ?? 'Test',
    author: partial.author ?? 'A',
    genre: partial.genre ?? 'Romance',
    year: partial.year ?? 2026,
    pages: partial.pages ?? 100,
    tropes: partial.tropes ?? [],
    cover: partial.cover ?? { palette: 'forest', ornament: 'wave', initials: 'T' },
    status: partial.status ?? 'read',
    rating: partial.rating ?? null,
    review: partial.review ?? '',
    notes: partial.notes ?? '',
    progress: partial.progress ?? 1,
    startedAt: partial.startedAt ?? null,
    finishedAt: partial.finishedAt ?? null,
    timesRead: partial.timesRead ?? 1,
    spice: partial.spice ?? null,
    contentWarnings: partial.contentWarnings ?? [],
    isbn: partial.isbn ?? null,
    createdAt: partial.createdAt ?? new Date().toISOString()
  };
}

const now = new Date('2026-12-23T10:00:00Z');

describe('stats', () => {
  it('readsPerMonth counts finished books per month, oldest first', () => {
    const books = [
      book({ finishedAt: '2026-11-10T10:00:00Z' }),
      book({ finishedAt: '2026-12-05T10:00:00Z' }),
      book({ finishedAt: '2026-12-20T10:00:00Z' }),
      book({ finishedAt: null })
    ];
    const out = readsPerMonth(books, 2, now);
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ month: '2026-11', count: 1 });
    expect(out[1]).toEqual({ month: '2026-12', count: 2 });
  });

  it('genreMix sums and sorts by count', () => {
    const books = [book({ genre: 'Romance' }), book({ genre: 'Mystery' }), book({ genre: 'Romance' })];
    const out = genreMix(books);
    expect(out[0]).toMatchObject({ genre: 'Romance', count: 2 });
    expect(out).toHaveLength(2);
  });

  it('ratingHistogram buckets ratings into 1-5, null excluded', () => {
    const books = [book({ rating: 1 }), book({ rating: 5 }), book({ rating: 5 }), book({ rating: null })];
    const out = ratingHistogram(books);
    expect(out[0].count).toBe(1);
    expect(out[4].count).toBe(2);
    expect(out.reduce((s, x) => s + x.count, 0)).toBe(3);
  });

  it('tropeCounts ranks by frequency', () => {
    const books = [
      book({ tropes: ['Slow Burn', 'Academic'] }),
      book({ tropes: ['Slow Burn'] }),
      book({ tropes: [] })
    ];
    const out = tropeCounts(books);
    expect(out[0]).toEqual({ trope: 'Slow Burn', count: 2 });
    expect(out[1]).toEqual({ trope: 'Academic', count: 1 });
  });

  it('spiceDistribution only counts romance books', () => {
    const books = [
      book({ spice: 3 }),
      book({ spice: 3 }),
      book({ spice: 5 }),
      book({ spice: null })
    ];
    const out = spiceDistribution(books);
    expect(out).toHaveLength(5);
    expect(out[2].count).toBe(2); // level 3
    expect(out[4].count).toBe(1); // level 5
    expect(out.reduce((s, x) => s + x.count, 0)).toBe(3);
  });

  it('readingStreak counts consecutive days ending today/yesterday', () => {
    // books started/finished on 10/12/23 (today) and 10/12/22
    const books = [
      book({ finishedAt: '2026-12-23T09:00:00Z' }),
      book({ finishedAt: '2026-12-22T09:00:00Z' }),
      book({ finishedAt: '2026-12-21T09:00:00Z' })
    ];
    expect(readingStreak(books, now)).toBe(3);
  });

  it('readingStreak tolerates streak ending yesterday', () => {
    const books = [
      book({ finishedAt: '2026-12-22T09:00:00Z' }),
      book({ finishedAt: '2026-12-21T09:00:00Z' })
    ];
    expect(readingStreak(books, now)).toBe(2);
  });

  it('readingStreak is 0 when there is no activity this week', () => {
    const books = [book({ finishedAt: '2026-10-01T09:00:00Z' })];
    expect(readingStreak(books, now)).toBe(0);
  });

  it('goalProgress counts finished this month', () => {
    const books = [
      book({ finishedAt: '2026-12-05T10:00:00Z', pages: 200 }),
      book({ finishedAt: '2026-12-10T10:00:00Z', pages: 300 }),
      book({ finishedAt: '2026-11-15T10:00:00Z', pages: 500 })
    ];
    const out = goalProgress(books, { goalBooksPerMonth: 2, goalPagesPerMonth: 500 }, now);
    expect(out.books).toBe(2);
    expect(out.pages).toBe(500);
  });

  it('averageRating averages rated books only', () => {
    const books = [book({ rating: 4 }), book({ rating: 2 }), book({ rating: null })];
    expect(averageRating(books)).toBe(3);
  });
});
