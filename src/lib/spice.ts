/**
 * Spice meter — real spice ratings from the Readark API, with a permanent
 * Firestore cache so the API is only hit on a cache miss.
 *
 * Source: the Readark Book Data API (https://readark.app/developers/) —
 * free JSON, CORS-open, ~1 request per second. We cache aggressively: the
 * catalogue is adult fiction and the data is a guide, not gospel, but it is
 * free and permanent — so every lookup we've ever done is served from the
 * cache without touching the network.
 *
 * The rules require crediting Readark (a visible link to readark.app)
 * wherever the ratings are shown — the form surfaces the link next to the
 * rating it applied.
 */
import { getFirebaseBundle } from './firebase';
import type { SpiceLevel } from './model';
import { enqueueReadark, readarkJson, normalizeBook as normalizeReadarkBook, safeReadarkUrl } from './readark';

/** A cached spice rating — one readark book, stored permanently. */
export interface SpiceData {
  slug: string;
  title: string;
  author: string;
  /** 1–5 (null = not rated — 0 means not rated). */
  spice: SpiceLevel | null;
  /** 1–5 (null = not rated — 0 means not rated). */
  darkness: number | null;
  /** The book's page on readark — the credit target. */
  permalink: string | null;
  fetchedAt: string;
}

export interface SpiceCache {
  read(key: string): Promise<SpiceData | null>;
  write(key: string, data: SpiceData): Promise<void>;
}

export interface SpiceLookupDeps {
  cache: SpiceCache;
  /** The actual API search — injected so tests stay offline. */
  fetchBook(search: string): Promise<SpiceData | null>;
}

/** Title → cache key — lowercase, alnum, dash-joined. Stable across users. */
export function spiceCacheKey(title: string): string {
  const slug = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? slug : '';
}

export async function lookupSpice(
  title: string,
  _author: string | null | undefined,
  deps: SpiceLookupDeps
): Promise<SpiceData | null> {
  const key = spiceCacheKey(title);
  if (!key) return null;
  const cached = await deps.cache.read(key);
  if (cached) return cached;
  const data = await enqueueReadark(() => deps.fetchBook(title));
  if (!data) return null;
  await deps.cache.write(key, data).catch(() => undefined);
  return data;
}

/** The API search — free-text search, best title match. Returns null when
 * the search fails or finds nothing. */
export const readarkLookup: SpiceLookupDeps['fetchBook'] = async (title) => {
  const json = await readarkJson<{ books?: unknown[] }>(`/books?search=${encodeURIComponent(title)}&per_page=5`);
  const books = Array.isArray(json?.books) ? json!.books! : [];
  const want = title.trim().toLowerCase();
  // Prefer an exact title match; otherwise the first hit — the API orders
  // its isbn/title-matched docs by relevance.
  const exact = books.find((b) => typeof (b as { title?: unknown })?.title === 'string' && (b as { title: string }).title.trim().toLowerCase() === want);
  const best = exact ?? books[0];
  if (!best) return null;
  const normalized = normalizeReadarkBook(best as Parameters<typeof normalizeReadarkBook>[0]);
  if (!normalized) return null;
  return {
    slug: normalized.slug,
    title: normalized.title,
    author: normalized.author,
    spice: normalized.spice,
    darkness: normalized.darkness,
    permalink: normalized.permalink,
    fetchedAt: new Date().toISOString()
  };
};

/** The Firestore-backed cache — top-level collection `spiceCache`, readable
 * by any signed-in user, validated on write by the rules. Shared across all
 * users — the cache is the API's permanent memory. */
export function firebaseSpiceCache(): SpiceCache {
  return {
    async read(key) {
      try {
        const bundle = await getFirebaseBundle();
        const { doc, getDoc } = await import('firebase/firestore');
        const snap = await getDoc(doc(bundle.firestore, 'spiceCache', key));
        if (!snap.exists()) return null;
        const d = snap.data() as Record<string, unknown>;
        const spice = typeof d.spice === 'number' && d.spice >= 1 && d.spice <= 5 ? (d.spice as SpiceLevel) : null;
        return {
          slug: typeof d.slug === 'string' ? d.slug : '',
          title: typeof d.title === 'string' ? d.title : '',
          author: typeof d.author === 'string' ? d.author : '',
          spice,
          darkness: typeof d.darkness === 'number' && d.darkness >= 1 && d.darkness <= 5 ? d.darkness : null,
          permalink: safeReadarkUrl(d.permalink),
          fetchedAt: typeof d.fetchedAt === 'string' ? d.fetchedAt : ''
        };
      } catch {
        return null;
      }
    },
    async write(key, data) {
      const bundle = await getFirebaseBundle();
      const { doc, setDoc } = await import('firebase/firestore');
      await setDoc(doc(bundle.firestore, 'spiceCache', key), {
        slug: data.slug,
        title: data.title,
        author: data.author,
        spice: data.spice,
        darkness: data.darkness,
        // Never write a URL the client wouldn't render — the rules cap
        // length, not shape.
        permalink: safeReadarkUrl(data.permalink),
        fetchedAt: data.fetchedAt,
        source: 'readark'
      });
    }
  };
}

/** The default deps — the Firestore cache + the readark search. */
export function defaultSpiceDeps(): SpiceLookupDeps {
  return { cache: firebaseSpiceCache(), fetchBook: readarkLookup };
}
