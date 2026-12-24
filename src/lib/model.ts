/**
 * Bookbound data model — the executable version of docs/spec.md §3.
 * Pure types + tiny pure helpers; no React, no DOM, no localStorage here.
 */

export type BookStatus = 'want' | 'reading' | 'read' | 'reread';
export type CopyStatus = 'owned' | 'checked-out' | 'lost';
export type CopyCondition = 'mint' | 'good' | 'fair' | 'poor';
export type SpiceLevel = 1 | 2 | 3 | 4 | 5;

export const BOOK_STATUSES: BookStatus[] = ['want', 'reading', 'read', 'reread'];
export const SPICE_LEVELS: SpiceLevel[] = [1, 2, 3, 4, 5];
export const COPY_CONDITIONS: CopyCondition[] = ['mint', 'good', 'fair', 'poor'];

export interface SpiceInfo {
  level: SpiceLevel;
  label: string;
  description: string;
}

/** romance.io flame scale — variants of heat, not hearts. */
export const SPICE_SCALE: Record<SpiceLevel, SpiceInfo> = {
  1: { level: 1, label: 'Glimpses & kisses', description: 'Meaningful glances, maybe a kiss; no sex on or off page' },
  2: { level: 2, label: 'Behind closed doors', description: 'Intimate scene occurs, reader is not present' },
  3: { level: 3, label: 'Open door', description: 'Reader-present intimate scene, euphemistic language for acts and body parts' },
  4: { level: 4, label: 'Explicit open door', description: '≥2 intimate scenes, explicit language, variety of sexual acts' },
  5: { level: 5, label: 'Explicit & plentiful', description: 'Several explicit scenes, variety of acts, throughout the book' }
};

export const TROPES = [
  'Enemies to Lovers',
  'Forced Proximity',
  'Billionaire / Wealthy',
  'Slow Burn',
  'Fake Dating',
  'Forbidden',
  'Second Chance',
  'Grumpy / Sunshine',
  'Academic',
  'Family / Mafia',
  'Business',
  'Redemption'
] as const;
export type Trope = (typeof TROPES)[number];

export const CONTENT_WARNINGS = [
  'violence',
  'captivity',
  'grief',
  'doom-spiral',
  'alcohol',
  'domestic-abuse',
  'death',
  'self-harm'
] as const;
export type ContentWarning = (typeof CONTENT_WARNINGS)[number];

export interface CoverSpec {
  palette: string; // key into COVER_PALETTES
  ornament: 'wave' | 'leaf' | 'star' | 'dots' | 'band' | 'ring';
  initials: string; // 1–2 letters shown on the cover
}

export interface Book {
  id: string;
  title: string;
  author: string;
  genre: string;
  year: number;
  pages: number;
  tropes: Trope[];
  cover: CoverSpec;
  status: BookStatus;
  rating: number | null; // null = unrated, 0 = rated zero
  review: string;
  notes: string;
  progress: number; // 0–1 fraction of pages read (clamped everywhere)
  startedAt: string | null; // ISO
  finishedAt: string | null; // ISO
  timesRead: number;
  spice: SpiceLevel | null; // null = non-romance
  contentWarnings: string[];
  isbn: string | null;
  /** Compressed JPEG data URL (~≤128KB) — local copy of the real cover, if any. */
  coverImage?: string | null;
  createdAt: string;
}

export interface Copy {
  id: string;
  bookId: string;
  locationId: string;
  condition: CopyCondition;
  status: CopyStatus;
  borrower: string | null;
  dueDate: string | null; // ISO yyyy-mm-dd
  createdAt: string;
}

export type LoanEventKind = 'out' | 'return' | 'lost' | 'note';

export interface LoanEvent {
  id: string;
  copyId: string;
  kind: LoanEventKind;
  by: string;
  at: string; // ISO
  note?: string;
}

export interface ShelfLocation {
  id: string;
  name: string;
  room: string; // free-form room label
  capacity: number;
}

export interface Profile {
  /** Given name — required for a share display name. */
  firstName: string;
  /** Optional family name — display only. */
  lastName?: string;
  /** Optional @handle for display — ~immutable tag, not a username. */
  handle?: string;
}

/** What the owner presents when sharing a library. No "none" — email is
 * always present (the invitation is always addressed by email or handle,
 * and the owner always has an email). */
export type ShareBy = 'email' | 'firstName' | 'fullName' | 'handle';

export const SHARE_BY_OPTIONS: ShareBy[] = ['email', 'firstName', 'fullName', 'handle'];

export interface Settings {
  goalBooksPerMonth: number;
  goalPagesPerMonth: number;
  profile?: Profile;
  /** What the owner presents as "Shared by" — resolved at invite time. */
  shareBy?: ShareBy;
}

export interface DiscoverCard {
  id: string;
  title: string;
  author: string;
  tropes: Trope[];
  spice: SpiceLevel;
  year: number;
  ratingAvg: number; // aggregate of past readers — fictional
  pairNote: string | null;
}

/**
 * A discovery-deck card — the one shape the Discover screen renders, whether
 * the card comes from the guest demo pool (seed) or the live Readark
 * catalogue (readark). The two sources fill different parts honestly — a
 * seed card carries fictional tropes/rating/year, a readark card carries
 * real price/bestseller/subgenre data and leaves the seed-only parts empty.
 */
export interface DiscoverView {
  id: string;
  source: 'seed' | 'readark';
  title: string;
  author: string;
  /** 1–5 (null = unrated — the readark list carries spice null). */
  spice: SpiceLevel | null;
  /** Seed only — the readark list does not publish a year. */
  year: number | null;
  /** Seed only — fictional aggregate rating. */
  ratingAvg: number | null;
  /** Seed only — the app's trope vocabulary; readark cards carry []. */
  tropes: Trope[];
  pairNote: string | null;
  /** Readark only — Amazon bestseller rank + category (rank 1 = bestseller). */
  bestseller: { rank: number; category: string } | null;
  /** Readark only — a real cover URL. */
  coverImage: string | null;
  /** Readark only — the book's subgenres. */
  subgenres: string[];
  /** Readark only — the book's page on readark. */
  permalink: string | null;
}

export interface Envelope {
  version: 1;
  books: Book[];
  copies: Copy[];
  loanEvents: LoanEvent[];
  locations: ShelfLocation[];
  discoverPool: DiscoverCard[];
  settings: Settings;
  dismissed: string[]; // ids of swiped-away discovery cards
}

export const DATA_VERSION = 1 as const;

/** Strict-ish JSON envelope — versioned so a future migrate() can walk old data. */
export function envelopeOf(partial: Omit<Envelope, 'version'>): Envelope {
  return { version: DATA_VERSION, ...partial };
}

/** v1 migration — lifts the current version unchanged; the seam for future bumps. */
export function migrate(raw: unknown): Envelope | null {
  if (raw === null || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== DATA_VERSION) return null;
  return {
    version: DATA_VERSION,
    books: Array.isArray(r.books) ? (r.books as Book[]) : [],
    copies: Array.isArray(r.copies) ? (r.copies as Copy[]) : [],
    loanEvents: Array.isArray(r.loanEvents) ? (r.loanEvents as LoanEvent[]) : [],
    locations: Array.isArray(r.locations) ? (r.locations as ShelfLocation[]) : [],
    discoverPool: Array.isArray(r.discoverPool) ? (r.discoverPool as DiscoverCard[]) : [],
    settings: (r.settings as Settings) ?? { goalBooksPerMonth: 1, goalPagesPerMonth: 500 },
    dismissed: Array.isArray(r.dismissed) ? (r.dismissed as string[]) : []
  };
}

/* ---- Pure helpers ---------------------------------------------------- */

export function todayISO(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function newId(prefix: string): string {
  // Deterministic-enough ids for personal scale — not cryptographic.
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

export function nanoidLike(): string {
  return newId('id');
}

export const COPY_STATUS_LABEL: Record<CopyStatus, string> = {
  owned: 'Owned',
  'checked-out': 'Out',
  lost: 'Lost'
};

export const COPY_CONDITION_LABEL: Record<CopyCondition, string> = {
  mint: 'Mint',
  good: 'Good',
  fair: 'Fair',
  poor: 'Poor'
};

export const BOOK_STATUS_LABEL: Record<BookStatus, string> = {
  want: 'Want to read',
  reading: 'Reading',
  read: 'Read',
  reread: 'Re-read'
};

export const STATUS_COLOR: Record<BookStatus, string> = {
  want: 'var(--color-sky)',
  reading: 'var(--color-caramel)',
  read: 'var(--color-sage)',
  reread: 'var(--color-plum)'
};

export const SPICE_LEVEL_PROBABLE: Record<SpiceLevel, string> = {
  1: 'Glimpses & kisses',
  2: 'Behind closed doors',
  3: 'Open door',
  4: 'Explicit open door',
  5: 'Explicit & plentiful'
};
