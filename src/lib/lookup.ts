/**
 * Metadata lookup for a scanned/typed ISBN.
 *
 * Source: Archive.org's keyless, CORS-open search. The 13-digit ISBN query
 * returns either zero hits or garbage top docs (verified), so we convert
 * 978/979 ISBN-13 → ISBN-10 and search the 10-digit form — that returns the
 * doc that actually lists the ISBN. Docs are picked by: does the doc's own
 * isbn array contain our ISBN (in either form) → most relevant; otherwise
 * the first doc (archive.org orders its isbn-matched docs by relevance).
 *
 * Cover image: derived directly from the ISBN — the Open Library covers
 * endpoint (CORS-open, ACAO:*) — no metadata call needed, works without the
 * archive.org doc being present.
 *
 * Failure is fine (spec R6): callers get null and the form continues with
 * manual fields pre-filled with the ISBN only.
 */
import { normalizeISBN } from './isbn';

export interface BookMetadata {
  title: string;
  author: string;
  year: number | null;
  isbn: string;
  /** First category from the source — null when the source has none. */
  genre: string | null;
  /** Hotlinkable cover thumbnail — null when the lookup failed entirely. */
  coverUrl: string | null;
}

const ARCHIVE_URL = 'https://archive.org/advancedsearch.php';
const OPEN_LIBRARY_COVERS = 'https://covers.openlibrary.org/b';

export interface LookupProvider {
  fetchByISBN(isbn: string): Promise<BookMetadata | null>;
}

/** Convert a 978/979 ISBN-13 to its ISBN-10 form (null when not convertible). */
export function isbn13To10(isbn: string): string | null {
  const s = normalizeISBN(isbn);
  if (s.length !== 13) return null;
  if (!s.startsWith('978') && !s.startsWith('979')) return null;
  const base = s.slice(3, 12);
  if (!/^[0-9]{9}$/.test(base)) return null;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(base[i]) * (10 - i);
  const check = (11 - (sum % 11)) % 11;
  return base + (check === 10 ? 'X' : String(check));
}

/** ISBN-10 → ISBN-13 (9790/978 prefix + check digit). */
export function isbn10To13(isbn: string): string | null {
  const s = normalizeISBN(isbn);
  if (s.length !== 10) return null;
  if (!/^[0-9]{9}[0-9X]$/.test(s)) return null;
  const check10 = s[9] === 'X' ? 10 : s.charCodeAt(9) - 48;
  let sum = 0;
  for (let i = 0; i < 9; i++) sum += (10 - i) * (s.charCodeAt(i) - 48);
  sum += check10;
  if (sum % 11 !== 0) return null;
  const digits = s.slice(0, 9);
  const isbn13Base = '978' + digits;
  let q = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(isbn13Base[i]);
    q += d * (i % 2 === 0 ? 1 : 3);
  }
  const check13 = (10 - (q % 10)) % 10;
  return isbn13Base + String(check13);
}

function cleanAuthor(creator: unknown): string {
  const raw = Array.isArray(creator) ? creator[0] : creator;
  if (typeof raw !== 'string') return '';
  let author = raw
    .replace(/,\s*\d{4}(\s*-\s*\d{4})?\s*$/, '')
    .replace(/,\s*author\s*$/i, '')
    .trim();
  author = author.replace(/\s*\([^)]*\)/g, '').trim();
  author = author.replace(/,\s*$/, '').trim();
  return author;
}

function coverUrlFor(isbn: string): string {
  return `${OPEN_LIBRARY_COVERS}/isbn/${normalizeISBN(isbn)}-M.jpg`;
}

interface ArchiveDoc {
  title?: unknown;
  creator?: unknown;
  year?: unknown;
  isbn?: unknown;
}

export const archiveOrgProvider: LookupProvider = {
  async fetchByISBN(isbn) {
    const clean = normalizeISBN(isbn);
    if (clean.length !== 13 && clean.length !== 10) return null;
    // Prefer the 10-digit form — the 13-digit query is unreliable.
    const isbn10 = clean.length === 13 ? isbn13To10(clean) : clean;
    const isbn13 = clean.length === 10 ? isbn10To13(clean) : clean;
    if (!isbn10 && !isbn13) return null;

    const tryQuery = async (query: string): Promise<{ docs: ArchiveDoc[]; numFound: number } | null> => {
      try {
        const url = `${ARCHIVE_URL}?q=${encodeURIComponent(query)}&fl[]=title&fl[]=creator&fl[]=year&fl[]=isbn&output=json&rows=5`;
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) return null;
        const json = (await res.json()) as { response?: { docs?: ArchiveDoc[]; numFound?: number } };
        const docs = json.response?.docs;
        return { docs: Array.isArray(docs) ? docs : [], numFound: json.response?.numFound ?? 0 };
      } catch {
        return null;
      }
    };

    // Try the 10-digit query first; fall back to 13-digit when it finds nothing.
    let docs: ArchiveDoc[] = [];
    if (isbn10) {
      const r = await tryQuery(`isbn:${isbn10}`);
      if (r?.docs.length) docs = r.docs;
    }
    if (docs.length === 0 && isbn13) {
      const r = await tryQuery(`isbn:${isbn13}`);
      if (r?.docs.length) docs = r.docs;
    }
    if (docs.length === 0) return null;

    // Pick the doc that explicitly lists our ISBN in its own isbn field —
    // archive.org lists reprints everywhere, so prefer the exact match.
    const want10 = isbn10 ?? clean;
    const want13 = isbn13 ?? clean;
    const isExact = (d: ArchiveDoc) => {
      const list = Array.isArray(d.isbn) ? d.isbn : d.isbn ? [d.isbn] : [];
      return list.some((v) => /^(978|979)/.test(String(v)) && String(v) === want13) || list.some((v) => String(v) === want10);
    };
    const doc = docs.find(isExact) ?? docs[0];
    const title = typeof doc.title === 'string' ? doc.title.trim() : '';
    if (!title) return null;
    const yearRaw = doc.year as number | string | undefined;
    const year = typeof yearRaw === 'number' ? yearRaw : yearRaw ? Number(yearRaw) : null;
    return {
      title,
      author: cleanAuthor(doc.creator),
      year: Number.isFinite(year) ? (year as number) : null,
      isbn: isbn13 ?? clean,
      // archive.org docs carry no reliable category signal — leave the genre
      // for the user (the Google Books fallback supplies it when archive fails)
      genre: null,
      coverUrl: coverUrlFor(isbn13 ?? clean)
    };
  }
};

/**
 * Google Books fallback — the internal /api/books proxy (bookbound-worker),
 * which keeps the API key server-side. Used when archive.org finds nothing
 * (archive.org is flaky/sparse for modern books). Server-side call: it
 * shares the app origin — no CORS, no key in the browser.
 */
export const googleBooksProvider: LookupProvider = {
  async fetchByISBN(isbn) {
    const clean = normalizeISBN(isbn);
    if (clean.length !== 13 && clean.length !== 10) return null;
    try {
      const res = await fetch(`/api/books?q=isbn:${encodeURIComponent(clean)}&max=1`, {
        headers: { Accept: 'application/json' }
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        items?: { title?: string; author?: string; year?: number | null; genre?: string | null }[];
      };
      const item = data?.items?.[0];
      if (!item?.title) return null;
      return {
        title: item.title,
        author: item.author ?? '',
        year: typeof item.year === 'number' && Number.isFinite(item.year) ? item.year : null,
        isbn: clean,
        genre: typeof item.genre === 'string' && item.genre.trim().length > 0 ? item.genre : null,
        // Cover stays Open Library — same endpoint as the app everywhere.
        coverUrl: coverUrlFor(clean)
      };
    } catch {
      return null;
    }
  }
};

/**
 * Default provider — no network in tests (swap via dependency injection).
 * archive.org first (keyless, broad coverage), then the internal proxy
 * (Google Books — covers books archive.org misses or returns garbage for).
 */
export const defaultLookupProvider: LookupProvider = {
  async fetchByISBN(isbn) {
    return (
      (await archiveOrgProvider.fetchByISBN(isbn)) ?? (await googleBooksProvider.fetchByISBN(isbn))
    );
  }
};

export async function lookupISBN(
  isbn: string,
  provider: LookupProvider = defaultLookupProvider
): Promise<BookMetadata | null> {
  return provider.fetchByISBN(isbn);
}
