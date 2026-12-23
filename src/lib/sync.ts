/**
 * Pure sync logic (spec §11) — no Firebase imports, no side effects.
 *
 * The persistence contract: Firestore is the source of truth once signed in;
 * localStorage stays as the offline cache. This module computes the diffs
 * between two local snapshots (what must be pushed to the remote) and the
 * one-time first upload. The thin remote adapter (src/lib/remote.ts) does the
 * I/O; keep this file pure so it can be unit-tested.
 */
import type { Book, Copy, LoanEvent, ShelfLocation, Settings } from './model';

export type CollectionName = 'books' | 'copies' | 'loans' | 'locations' | 'settings';

export const SETTINGS_DOC_ID = 'app';

export interface LocalSnapshot {
  books: Book[];
  copies: Copy[];
  loanEvents: LoanEvent[];
  locations: ShelfLocation[];
  settings: Settings;
}

export interface DocWrite {
  collection: CollectionName;
  id: string;
  data: Record<string, unknown>;
}

export interface RemoteDelete {
  collection: CollectionName;
  id: string;
}

export interface SnapshotDiff {
  writes: DocWrite[];
  deletes: RemoteDelete[];
}

/** Canonicalize a value so structurally-equal entities stringify identically. */
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value as Record<string, unknown>).sort()) {
      out[key] = canonical((value as Record<string, unknown>)[key]);
    }
    return out;
  }
  return value;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonical(value));
}

export function entityChanged<T extends { id: string }>(prev: T | undefined, next: T): boolean {
  if (prev === undefined) return true;
  return canonicalJson(prev) !== canonicalJson(next);
}

/** Upsert every item in `next` that differs from `prev`; collect deletions. */
export function diffCollection<T extends { id: string }>(
  prev: readonly T[],
  next: readonly T[]
): { upsert: T[]; deletedIds: string[] } {
  const prevById = new Map(prev.map((item) => [item.id, item]));
  const nextById = new Map(next.map((item) => [item.id, item]));
  const upsert: T[] = [];
  for (const item of nextById.values()) {
    if (entityChanged(prevById.get(item.id), item)) upsert.push(item);
  }
  const deletedIds: string[] = [];
  for (const item of prevById.values()) {
    if (!nextById.has(item.id)) deletedIds.push(item.id);
  }
  return { upsert, deletedIds };
}

export function snapshotIsEmpty(s: LocalSnapshot): boolean {
  return (
    s.books.length === 0 &&
    s.copies.length === 0 &&
    s.loanEvents.length === 0 &&
    s.locations.length === 0
  );
}

/** The one-time first upload: every local entity, plus the settings doc. */
export function buildFirstUpload(s: LocalSnapshot): DocWrite[] {
  const writes: DocWrite[] = [];
  for (const b of s.books) writes.push({ collection: 'books', id: b.id, data: { ...b } });
  for (const c of s.copies) writes.push({ collection: 'copies', id: c.id, data: { ...c } });
  for (const l of s.loanEvents) writes.push({ collection: 'loans', id: l.id, data: { ...l } });
  for (const loc of s.locations) writes.push({ collection: 'locations', id: loc.id, data: { ...loc } });
  writes.push({ collection: 'settings', id: SETTINGS_DOC_ID, data: { ...s.settings } });
  return writes;
}

/** Incremental diffs between two snapshots of the local store. */
export function diffSnapshot(prev: LocalSnapshot, next: LocalSnapshot): SnapshotDiff {
  const writes: DocWrite[] = [];
  const deletes: RemoteDelete[] = [];

  const books = diffCollection(prev.books, next.books);
  for (const b of books.upsert) writes.push({ collection: 'books', id: b.id, data: { ...b } });
  for (const id of books.deletedIds) deletes.push({ collection: 'books', id });

  const copies = diffCollection(prev.copies, next.copies);
  for (const c of copies.upsert) writes.push({ collection: 'copies', id: c.id, data: { ...c } });
  for (const id of copies.deletedIds) deletes.push({ collection: 'copies', id });

  const loans = diffCollection(prev.loanEvents, next.loanEvents);
  for (const l of loans.upsert) writes.push({ collection: 'loans', id: l.id, data: { ...l } });
  for (const id of loans.deletedIds) deletes.push({ collection: 'loans', id });

  const locations = diffCollection(prev.locations, next.locations);
  for (const loc of locations.upsert) writes.push({ collection: 'locations', id: loc.id, data: { ...loc } });
  for (const id of locations.deletedIds) deletes.push({ collection: 'locations', id });

  if (canonicalJson(prev.settings) !== canonicalJson(next.settings)) {
    writes.push({ collection: 'settings', id: SETTINGS_DOC_ID, data: { ...next.settings } });
  }

  return { writes, deletes };
}
