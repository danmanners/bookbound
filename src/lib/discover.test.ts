/**
 * Discover — the readark list path. The cache is the API's permanent memory:
 * a hit must never touch the network. Fetch failures must degrade cleanly.
 */
import { describe, it, expect, vi } from 'vitest';
import {
  listBooks,
  discoverCacheKey,
  viewOfSeedCard,
  viewOfReadarkBook,
  type DiscoverCache
} from './discover';
import { normalizeBook, normalizeList } from './readark';
import type { DiscoverCard } from './model';

const SEED_CARD: DiscoverCard = {
  id: 'card-1',
  title: 'The Gilded Cage',
  author: 'Elena Marsh',
  tropes: ['Enemies to Lovers', 'Forced Proximity'],
  spice: 3,
  year: 2024,
  ratingAvg: 4.2,
  pairNote: null
};

function makeBook(overrides: Record<string, unknown> = {}) {
  return {
    id: 10139,
    slug: 'the-poison-daughter',
    full_title: 'The Poison Daughter',
    title: 'The Poison Daughter',
    author: 'Sheila Masterson',
    authors: [{ name: 'Sheila Masterson', slug: 'sheila-masterson' }],
    spice: 2,
    darkness: 3,
    cover: 'https://readark.app/wp-content/uploads/2026/06/cover.jpg',
    cover_lg: 'https://readark.app/wp-content/uploads/2026/06/cover.jpg',
    permalink: 'https://readark.app/product/the-poison-daughter/',
    buy_url: 'https://www.amazon.com/dp/1638935971?tag=readark-app-20',
    subgenres: [{ name: 'Dark Romantasy / Dark Fantasy', slug: 'dark-romantasy' }],
    bestseller: { rank: 1, category: 'Vampire Romances', score: 100, is_bestseller: true },
    rating: null,
    ...overrides
  };
}

function memCache(overrides: {
  read?(key: string): Promise<import('./readark').ReadarkBook[] | null>;
  write?(key: string, books: import('./readark').ReadarkBook[]): Promise<void>;
} = {}): DiscoverCache & { writes: Array<{ key: string; books: unknown[] }> } {
  const writes: Array<{ key: string; books: unknown[] }> = [];
  return {
    writes,
    read: overrides.read ?? (async () => null),
    write: overrides.write ?? (async (key, books) => { writes.push({ key, books }); })
  };
}

function makeDeps({ cached = null, fetchOk = true, fetchError = false, reads = { count: 0 } }: {
  cached?: import('./readark').ReadarkBook[] | null;
  fetchOk?: boolean;
  fetchError?: boolean;
  reads?: { count: number };
} = {}) {
  const cache = memCache({
    read: async () => { reads.count++; return cached; }
  });
  const fetchList = vi.fn(async () => {
    if (fetchError) throw new Error('network down');
    if (!fetchOk) return null;
    return { books: [makeBook(), makeBook({ id: 2, slug: 'fourth-wing', title: 'Fourth Wing', bestseller: { rank: 1, category: 'Dragons & Mythical Creatures', score: 100, is_bestseller: true } })] };
  });
  return { cache, fetchList, reads };
}

describe('discoverCacheKey', () => {
  it('is stable and reflects the query', () => {
    expect(discoverCacheKey({ orderby: 'bestseller', perPage: 24 })).toBe('bestseller:24');
    expect(discoverCacheKey({ orderby: 'score', perPage: 48 })).toBe('score:48');
    expect(discoverCacheKey({})).toBe('bestseller:24');
  });
});

describe('normalizeBook', () => {
  it('normalizes a full list entry', () => {
    const book = normalizeBook(makeBook());
    expect(book).not.toBeNull();
    expect(book!.slug).toBe('the-poison-daughter');
    expect(book!.title).toBe('The Poison Daughter');
    expect(book!.spice).toBe(2);
    expect(book!.darkness).toBe(3);
    expect(book!.bestseller?.rank).toBe(1);
    expect(book!.bestseller?.category).toBe('Vampire Romances');
    expect(book!.subgenres).toEqual(['Dark Romantasy / Dark Fantasy']);
    expect(book!.cover).toContain('readark.app');
    expect(book!.permalink).toContain('readark.app');
  });

  it('rejects half-formed entries', () => {
    expect(normalizeBook({ title: '', slug: 'x' } as never)).toBeNull();
    expect(normalizeBook({ title: 'x', slug: '' } as never)).toBeNull();
    expect(normalizeBook({ title: 'x', slug: 'x', spice: 99 } as never)).not.toBeNull(); // spice dropped, not crash
  });

  it('drops a spice outside 1-5', () => {
    const book = normalizeBook(makeBook({ spice: 99 }));
    expect(book!.spice).toBeNull();
  });

  it('keeps the raw bestseller rank even if category is missing', () => {
    const book = normalizeBook(makeBook({ bestseller: { rank: 3, category: '', score: 50, is_bestseller: false } }));
    expect(book!.bestseller?.rank).toBe(3);
    expect(book!.bestseller?.category).toBe('');
  });
});

describe('normalizeList', () => {
  it('normalizes, de-duplicates and rejects garbage', () => {
    const json = {
      books: [
        makeBook(),
        makeBook({ id: 99 }), // same slug → duplicate
        { title: '', slug: '' }, // invalid
        makeBook({ id: 2, slug: 'fourth-wing', title: 'Fourth Wing' })
      ]
    };
    const books = normalizeList(json);
    expect(books.map((b) => b.slug)).toEqual(['the-poison-daughter', 'fourth-wing']);
  });

  it('returns [] for garbage', () => {
    expect(normalizeList(null)).toEqual([]);
    expect(normalizeList({})).toEqual([]);
    expect(normalizeList({ books: 'nope' })).toEqual([]);
  });
});

describe('listBooks', () => {
  it('serves a cache hit with zero network calls', async () => {
    const cached = [makeBook()].map((b) => normalizeBook(b)!);
    const { cache, fetchList, reads: r } = makeDeps({ cached });
    const books = await listBooks({ orderby: 'bestseller', perPage: 24 }, { cache, fetchList });
    expect(books).not.toBeNull();
    expect(books![0].slug).toBe('the-poison-daughter');
    expect(r.count).toBe(1);
    expect(fetchList).not.toHaveBeenCalled(); // cache hit = no network
  });

  it('misses the cache, fetches once and writes the result', async () => {
    const { cache, fetchList } = makeDeps();
    const books = await listBooks({ orderby: 'bestseller', perPage: 24 }, { cache, fetchList });
    expect(books).not.toBeNull();
    expect(books!.length).toBe(2);
    expect(fetchList).toHaveBeenCalledTimes(1);
    expect(cache.writes).toHaveLength(1);
    expect(cache.writes[0].key).toBe('bestseller:24');
    expect(cache.writes[0].books).toHaveLength(2);
  });

  it('returns null on a fetch failure and never writes', async () => {
    const { cache, fetchList } = makeDeps({ fetchOk: false });
    const books = await listBooks({ orderby: 'bestseller', perPage: 24 }, { cache, fetchList });
    expect(books).toBeNull();
    expect(cache.writes).toHaveLength(0);
  });

  it('returns null when the fetch throws', async () => {
    const { cache, fetchList } = makeDeps({ fetchError: true });
    const books = await listBooks({ orderby: 'bestseller', perPage: 24 }, { cache, fetchList });
    expect(books).toBeNull();
    expect(cache.writes).toHaveLength(0);
  });

  it('returns null when the API returns an empty catalogue', async () => {
    const cache = memCache();
    const books = await listBooks(
      { orderby: 'bestseller', perPage: 24 },
      { cache, fetchList: async () => ({ books: [] }) }
    );
    expect(books).toBeNull();
    expect(cache.writes).toHaveLength(0);
  });

  it('a cache-write failure never breaks the lookup', async () => {
    const failingCache = {
      read: async () => null,
      write: async () => { throw new Error('firestore unavailable'); }
    };
    const fetchList = vi.fn(async () => ({ books: [makeBook()] }));
    const books = await listBooks({ orderby: 'bestseller', perPage: 24 }, { cache: failingCache, fetchList });
    expect(books).not.toBeNull();
  });
});

describe('viewOfSeedCard / viewOfReadarkBook', () => {
  it('maps a seed card honestly', () => {
    const view = viewOfSeedCard(SEED_CARD);
    expect(view.source).toBe('seed');
    expect(view.id).toBe('card-1');
    expect(view.tropes).toEqual(['Enemies to Lovers', 'Forced Proximity']);
    expect(view.year).toBe(2024);
    expect(view.ratingAvg).toBe(4.2);
    expect(view.coverImage).toBeNull();
    expect(view.bestseller).toBeNull();
  });

  it('maps a readark book honestly — nothing fabricated', () => {
    const book = normalizeBook(makeBook())!;
    const view = viewOfReadarkBook(book);
    expect(view.source).toBe('readark');
    expect(view.id).toBe('real_the-poison-daughter');
    expect(view.title).toBe('The Poison Daughter');
    expect(view.author).toBe('Sheila Masterson');
    expect(view.spice).toBe(2);
    expect(view.year).toBeNull(); // the list does not publish a year
    expect(view.ratingAvg).toBeNull();
    expect(view.tropes).toEqual([]); // the list does not publish tropes
    expect(view.bestseller).toEqual({ rank: 1, category: 'Vampire Romances' });
    expect(view.subgenres).toEqual(['Dark Romantasy / Dark Fantasy']);
    expect(view.permalink).toContain('readark.app');
    expect(view.coverImage).toContain('readark.app');
  });
});

describe('URL defense — permalinks/covers never render unvalidated', () => {
  it('normalizeBook collapses javascript: and non-readark permalinks to null', () => {
    const evil = normalizeBook(makeBook({ permalink: 'javascript:alert(1)' }));
    expect(evil!.permalink).toBeNull();
    const other = normalizeBook(makeBook({ permalink: 'https://evil.example.com/evil' }));
    expect(other!.permalink).toBeNull();
    const good = normalizeBook(makeBook({ permalink: 'https://readark.app/product/the-poison-daughter/' }));
    expect(good!.permalink).toBe('https://readark.app/product/the-poison-daughter/');
  });

  it('normalizeBook collapses non-https and non-readark covers to null', () => {
    expect(normalizeBook(makeBook({ cover: 'javascript:alert(1)' }))!.cover).toBeNull();
    expect(normalizeBook(makeBook({ cover: 'http://readark.app/insecure.jpg' }))!.cover).toBeNull();
    expect(normalizeBook(makeBook({ cover: 'https://attacker.com/tracker.png' }))!.cover).toBeNull();
  });

  it('viewOfReadarkBook applies the same defense at render time (poisoned doc)', () => {
    const evil = { slug: 'x', title: 'X', author: 'A', fullTitle: 'X', authors: [], spice: 2, darkness: 1, cover: 'javascript:alert(1)', permalink: 'https://evil.com/', subgenres: [], bestseller: null, id: 0 } as import('./readark').ReadarkBook;
    const view = viewOfReadarkBook(evil);
    expect(view.coverImage).toBeNull();
    expect(view.permalink).toBeNull();
  });
});

describe('isFreshSnapshot — the 24h window, honestly', () => {
  it('rejects stale, future-dated and unparseable snapshots', async () => {
    const { isFreshSnapshot } = await import('./discover');
    const now = Date.now();
    expect(isFreshSnapshot(new Date(now - 60 * 60 * 1000).toISOString(), now)).toBe(true);
    expect(isFreshSnapshot(new Date(now - 25 * 60 * 60 * 1000).toISOString(), now)).toBe(false);
    expect(isFreshSnapshot(new Date(now + 2 * 60 * 1000).toISOString(), now)).toBe(false);
    expect(isFreshSnapshot(new Date(now + 500).toISOString(), now)).toBe(true); // small clock skew is fine
    expect(isFreshSnapshot('not a date', now)).toBe(false);
    expect(isFreshSnapshot(null, now)).toBe(false);
  });
});
