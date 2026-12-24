/**
 * Readark — book discovery. One list call per unique query, cached permanently
 * in Firestore for 24h so the deck serves from the cache on every mount.
 *
 * Anti-abuse posture: the readark API is free but rate-limited (~1/sec). The
 * shared cache means the API is hit at most once per query per 24 hours ACROSS
 * all signed-in users. The client-side queue (in readark.ts) guarantees no
 * burst even on a cache miss.
 */
import { getFirebaseBundle } from './firebase';
import { enqueueReadark, readarkJson, normalizeList, normalizeBook, safeReadarkUrl, type ReadarkBook } from './readark';

export const DISCOVER_TTL_MS = 24 * 60 * 60 * 1000; // 24h — the deck rotates daily-ish

export interface DiscoverParams {
  orderby?: 'bestseller' | 'newest' | 'score';
  perPage?: number;
}

/** The 24h window — a snapshot must be neither stale nor future-dated. */
export function isFreshSnapshot(fetchedAt: string | null, now: number = Date.now()): boolean {
  const ts = typeof fetchedAt === 'string' ? Date.parse(fetchedAt) : NaN;
  if (Number.isNaN(ts)) return false;
  const age = now - ts;
  return age >= -60_000 && age <= DISCOVER_TTL_MS;
}

export interface DiscoverCache {
  read(key: string): Promise<ReadarkBook[] | null>;
  write(key: string, books: ReadarkBook[]): Promise<void>;
}

/** Stable cache key for a query — the snapshot is shared across all users. */
export function discoverCacheKey(params: DiscoverParams): string {
  const orderby = params.orderby ?? 'bestseller';
  const perPage = params.perPage ?? 24;
  return `${orderby}:${perPage}`;
}

/** Build the request path. */
function discoverPath(params: DiscoverParams): string {
  const orderby = params.orderby ?? 'bestseller';
  const perPage = params.perPage ?? 24;
  const q = new URLSearchParams({ orderby, per_page: String(perPage), page: '1' });
  return `/books?${q.toString()}`;
}

/** List (bestseller) books for the deck. Returns null on a total failure —
 * the caller decides whether to fall back to seeds or show empty. */
export async function listBooks(
  params: DiscoverParams,
  deps: { cache: DiscoverCache; fetchList?(path: string): Promise<unknown> }
): Promise<ReadarkBook[] | null> {
  const key = discoverCacheKey(params);
  const cached = await deps.cache.read(key);
  if (cached && cached.length > 0) return cached;

  const path = discoverPath(params);
  const fetchList = deps.fetchList ?? (async (p: string) => readarkJson<unknown>(p));
  // One call in flight, min 1s between requests — the API's stated limit.
  let json: unknown;
  try {
    json = await enqueueReadark(() => fetchList(path));
  } catch {
    return null;
  }
  if (!json) return null;
  const books = normalizeList(json);
  if (books.length === 0) return null;
  await deps.cache.write(key, books).catch(() => undefined);
  return books;
}

/** The default search — one call, normalized. Never called for guests. */
export const readarkListFetch = async (path: string) => readarkJson<unknown>(path);

/** The Firestore-backed cache — `discoverCache/{key}`, shared across all
 * signed-in users. The read checks the TTL — stale snapshots are re-fetched. */
export function firebaseDiscoverCache(): DiscoverCache {
  return {
    async read(key) {
      try {
        const bundle = await getFirebaseBundle();
        const { doc, getDoc } = await import('firebase/firestore');
        const snap = await getDoc(doc(bundle.firestore, 'discoverCache', key));
        if (!snap.exists()) return null;
        const d = snap.data() as Record<string, unknown>;
        if (!isFreshSnapshot(typeof d.fetchedAt === 'string' ? d.fetchedAt : null)) return null;
        if (!Array.isArray(d.books) || d.books.length === 0) return null;
        // The doc is shared across users and can be poisoned — re-run the
        // same normalization the client does on write. Anything that fails
        // validation (bad shape, wrong URLs, off-range spice) is dropped
        // before it can reach the deck.
        const books = d.books
          .map((b) => (b && typeof b === 'object' ? (b as Parameters<typeof normalizeBook>[0]) : null))
          .map((b) => (b ? normalizeBook(b) : null))
          .filter((b): b is ReadarkBook => b !== null);
        if (books.length === 0) return null;
        return books;
      } catch {
        return null;
      }
    },
    async write(key, books) {
      const bundle = await getFirebaseBundle();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(doc(bundle.firestore, 'discoverCache', key), {
        key,
        orderby: (key.split(':')[0] as 'bestseller' | 'newest' | 'score') ?? 'bestseller',
        perPage: Number(key.split(':')[1] ?? '24'),
        fetchedAt: new Date().toISOString(),
        source: 'readark',
        books
      });
    }
  };
}

/** The default deps — the Firestore cache + the real readark call. */
export function defaultDiscoverDeps(): { cache: DiscoverCache; fetchList: (path: string) => Promise<unknown> } {
  return { cache: firebaseDiscoverCache(), fetchList: readarkListFetch };
}

/* ---- the deck's view cards ─────────────────────────────────────────── */

import type { DiscoverCard, DiscoverView } from './model';

/** A seed card → the deck's view — fictional metadata, marked as itself. */
export function viewOfSeedCard(card: DiscoverCard): DiscoverView {
  return {
    id: card.id,
    source: 'seed',
    title: card.title,
    author: card.author,
    spice: card.spice,
    year: card.year,
    ratingAvg: card.ratingAvg,
    tropes: [...card.tropes],
    pairNote: card.pairNote,
    bestseller: null,
    coverImage: null,
    subgenres: [],
    permalink: null
  };
}

/** A readark book → a real deck card. Nothing is fabricated — year, rating,
 * tropes and pairings stay null (the list endpoint does not publish them). */
export function viewOfReadarkBook(book: ReadarkBook): DiscoverView {
  return {
    id: `real_${book.slug}`,
    source: 'readark',
    title: book.title,
    author: book.author,
    spice: book.spice,
    year: null,
    ratingAvg: null,
    tropes: [],
    pairNote: null,
    bestseller: book.bestseller ? { rank: book.bestseller.rank, category: book.bestseller.category } : null,
    coverImage: safeReadarkUrl(book.cover),
    subgenres: book.subgenres,
    permalink: safeReadarkUrl(book.permalink)
  };
}
