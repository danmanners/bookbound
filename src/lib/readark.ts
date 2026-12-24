/**
 * Readark Book Data API — the one client for every call to readark.app.
 *
 * Source: https://readark.app/developers/ — free JSON, CORS-open, ~1 request
 * per second. Every readark call in the app goes through the single queue
 * below — one request in flight, minimum 1 second between requests — so a
 * session can never burst past the API's stated limit (and the shared
 * Firestore cache, checked before any call, means most sessions never hit
 * the API at all).
 *
 * The list endpoint carries everything the deck needs: title, author, slug,
 * spice, darkness, bestseller, subgenres, cover, permalink. The detail
 * endpoint (tropes, page_count, published, content_warnings) is NOT called
 * for discovery — the deck must work from one call.
 */
import type { SpiceLevel } from './model';

export const API_BASE = 'https://readark.app/wp-json/readark/v1';
const MIN_INTERVAL_MS = 1000; // ~1 request per second — the API's stated limit
const DEFAULT_TIMEOUT_MS = 10_000;

/** Only https URLs on the readark host may be rendered as links/images — a
 * poisoned cache doc or a weird upstream payload collapses to null instead
 * of becoming an href or a tracking pixel. */
export function safeReadarkUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  try {
    const u = new URL(url.trim());
    if (u.protocol !== 'https:') return null;
    if (u.hostname !== 'readark.app' && !u.hostname.endsWith('.readark.app')) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** One readark book — the lean list shape, normalized for the deck. */
export interface ReadarkBook {
  id: number;
  slug: string;
  fullTitle: string;
  title: string;
  author: string;
  authors: string[];
  /** 1–5 (null = not rated). */
  spice: SpiceLevel | null;
  /** 1–5 (null = not rated). */
  darkness: number | null;
  /** 300px cover (null if the API has none). */
  cover: string | null;
  permalink: string | null;
  subgenres: string[];
  bestseller: { rank: number; category: string; score: number; isBestseller: boolean } | null;
}

/* ---- rate-limited fetch plumbing ────────────────────────────────── */

let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

/** Serialize every readark call through one queue — one in flight, min 1s
 * between requests. */
export function enqueueReadark<T>(fn: () => Promise<T>): Promise<T> {
  const p = queue.then(async () => {
    const wait = MIN_INTERVAL_MS - (Date.now() - lastRequestAt);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    lastRequestAt = Date.now();
    return fn();
  });
  queue = p.catch(() => undefined);
  return p;
}

/** Fetch + parse JSON against the readark API. Returns null on any failure —
 * the caller decides how to fall back. */
export async function readarkJson<T = unknown>(path: string): Promise<T | null> {
  const url = `${API_BASE}${path}`;
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'bookbound/0.7.0' },
      // AbortSignal.timeout is available in modern browsers and Node ≥18.
      signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS)
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

/* ---- normalization ──────────────────────────────────────────────── */

interface ReadarkListBook {
  id?: unknown;
  slug?: unknown;
  full_title?: unknown;
  title?: unknown;
  author?: unknown;
  authors?: unknown;
  spice?: unknown;
  darkness?: unknown;
  cover?: unknown;
  permalink?: unknown;
  subgenres?: unknown;
  bestseller?: unknown;
}

function normalizeBestseller(raw: unknown): ReadarkBook['bestseller'] {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rank = typeof obj.rank === 'number' ? obj.rank : null;
  const category = typeof obj.category === 'string' ? obj.category.trim() : '';
  const score = typeof obj.score === 'number' ? obj.score : 0;
  const isBestseller = obj.is_bestseller === true;
  if (rank === null) return null;
  return { rank, category, score, isBestseller };
}

function normalizeSubgenres(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((s) => (s && typeof s === 'object' ? (s as Record<string, unknown>).name : null))
    .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    .slice(0, 4);
}

/** Normalize a raw list entry. Returns null when the title or slug is
 * missing — a half-formed entry is not a book. */
export function normalizeBook(raw: ReadarkListBook): ReadarkBook | null {
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : null;
  const slug = typeof raw.slug === 'string' && raw.slug.trim() ? raw.slug.trim() : null;
  if (!title || !slug) return null;
  const fullTitle = typeof raw.full_title === 'string' && raw.full_title.trim() ? raw.full_title.trim() : title;
  const author = typeof raw.author === 'string' ? raw.author.trim() : '';
  const authors = Array.isArray(raw.authors)
    ? raw.authors.map((a) => (a && typeof a === 'object' ? (a as Record<string, unknown>).name : null)).filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
    : [];
  const spice = typeof raw.spice === 'number' && raw.spice >= 1 && raw.spice <= 5 ? (raw.spice as SpiceLevel) : null;
  const darkness = typeof raw.darkness === 'number' && raw.darkness >= 1 && raw.darkness <= 5 ? raw.darkness : null;
  return {
    id: typeof raw.id === 'number' ? raw.id : 0,
    slug,
    fullTitle,
    title,
    author,
    authors,
    spice,
    darkness,
    cover: safeReadarkUrl(raw.cover),
    permalink: safeReadarkUrl(raw.permalink),
    subgenres: normalizeSubgenres(raw.subgenres),
    bestseller: normalizeBestseller(raw.bestseller)
  };
}

/** Parse a list endpoint response into a normalized, de-duplicated array. */
export function normalizeList(json: unknown): ReadarkBook[] {
  if (!json || typeof json !== 'object') return [];
  const books = (json as Record<string, unknown>).books;
  if (!Array.isArray(books)) return [];
  const seen = new Set<string>();
  const out: ReadarkBook[] = [];
  for (const raw of books) {
    const book = normalizeBook(raw as ReadarkListBook);
    if (!book || seen.has(book.slug)) continue;
    seen.add(book.slug);
    out.push(book);
  }
  return out;
}
