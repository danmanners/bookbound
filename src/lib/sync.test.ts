import { describe, it, expect } from 'vitest';
import type { Book, Copy, LoanEvent, ShelfLocation, Settings } from './model';
import {
  buildFirstUpload,
  diffSnapshot,
  diffCollection,
  snapshotIsEmpty,
  SETTINGS_DOC_ID,
  type LocalSnapshot
} from './sync';

const book = (overrides: Partial<Book> = {}): Book => ({
  id: 'bk_1',
  title: 'A Book',
  author: 'An Author',
  genre: 'Mystery',
  year: 2025,
  pages: 320,
  tropes: ['Slow Burn'],
  cover: { palette: 'ember', ornament: 'leaf', initials: 'AB' },
  status: 'reading',
  rating: 4,
  review: '',
  notes: '',
  progress: 0.5,
  startedAt: '2026-01-01T00:00:00.000Z',
  finishedAt: null,
  timesRead: 0,
  spice: 2,
  contentWarnings: [],
  isbn: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides
});

const copy = (overrides: Partial<Copy> = {}): Copy => ({
  id: 'cp_1',
  bookId: 'bk_1',
  locationId: 'loc_1',
  condition: 'good',
  status: 'owned',
  borrower: null,
  dueDate: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  ...overrides
});

const loan = (overrides: Partial<LoanEvent> = {}): LoanEvent => ({
  id: 'ln_1',
  copyId: 'cp_1',
  kind: 'out',
  by: 'Ada',
  at: '2026-01-01T00:00:00.000Z',
  ...overrides
});

const location = (overrides: Partial<ShelfLocation> = {}): ShelfLocation => ({
  id: 'loc_1',
  name: 'Kitchen Shelf',
  room: 'kitchen',
  capacity: 40,
  ...overrides
});

const settings = (overrides: Partial<Settings> = {}): Settings => ({
  goalBooksPerMonth: 2,
  goalPagesPerMonth: 600,
  ...overrides
});

const snapshot = (overrides: Partial<LocalSnapshot> = {}): LocalSnapshot => ({
  books: [book()],
  copies: [copy()],
  loanEvents: [loan()],
  locations: [location()],
  settings: settings(),
  ...overrides
});

describe('diffCollection', () => {
  it('emits no upserts when prev and next are identical', () => {
    const prev = [book(), copy()];
    const next = [{ ...book() }, { ...copy() }];
    expect(diffCollection(prev as never, next as never)).toEqual({ upsert: [], deletedIds: [] });
  });

  it('detects an added entity as an upsert', () => {
    const next = [book(), book({ id: 'bk_2', title: 'New Book' })];
    const prev = [book()];
    const diff = diffCollection(prev as never, next as never);
    expect(diff.upsert.map((e) => e.id)).toEqual(['bk_2']);
    expect(diff.deletedIds).toEqual([]);
  });

  it('detects a changed entity as an upsert (deep, not by reference)', () => {
    const prev = [book()];
    const next = [book({ progress: 0.9, rating: 5 })];
    const diff = diffCollection(prev as never, next as never);
    expect(diff.deletedIds).toEqual([]);
    expect(diff.upsert.map((e) => e.id)).toEqual(['bk_1']);
  });

  it('detects deletions and ignores unchanged entities', () => {
    const prev = [book(), book({ id: 'bk_9', title: 'Other' })];
    const next = [book()];
    const diff = diffCollection(prev as never, next as never);
    expect(diff.upsert).toEqual([]);
    expect(diff.deletedIds).toEqual(['bk_9']);
  });

  it('handles key order changes via canonicalization', () => {
    const prev = [{ id: 'bk_1', title: 'A', author: 'B' }] as Book[];
    const next = [{ ...prev[0], author: 'B', title: 'A' }] as Book[];
    // identical content, different key order — nothing should be pushed
    expect(diffCollection(prev as never, next as never).upsert).toEqual([]);
  });
});

describe('snapshotIsEmpty', () => {
  it('is true only when every collection is empty', () => {
    expect(snapshotIsEmpty({ books: [], copies: [], loanEvents: [], locations: [], settings: settings() })).toBe(true);
    expect(snapshotIsEmpty({ books: [book()], copies: [], loanEvents: [], locations: [], settings: settings() })).toBe(false);
  });
});

describe('buildFirstUpload', () => {
  it('emits one write per entity plus the settings doc', () => {
    const writes = buildFirstUpload(snapshot());
    expect(writes).toHaveLength(4 + 1); // 1 book + 1 copy + 1 loan + 1 location + 1 settings
    const byKey = new Map(writes.map((w) => [`${w.collection}/${w.id}`, w] as const));
    expect(byKey.has('books/bk_1')).toBe(true);
    expect(byKey.has('copies/cp_1')).toBe(true);
    expect(byKey.has('loans/ln_1')).toBe(true);
    expect(byKey.has('locations/loc_1')).toBe(true);
    expect(byKey.has(`settings/${SETTINGS_DOC_ID}`)).toBe(true);
    expect(byKey.get(`settings/${SETTINGS_DOC_ID}`)?.data).toMatchObject({ goalBooksPerMonth: 2 });
  });

  it('always emits the settings doc even when local is empty', () => {
    const writes = buildFirstUpload({ books: [], copies: [], loanEvents: [], locations: [], settings: settings() });
    expect(writes).toHaveLength(1);
    expect(writes[0].collection).toBe('settings');
  });
});

describe('diffSnapshot', () => {
  it('is a no-op when snapshots are structurally identical', () => {
    const a = snapshot();
    const b = snapshot();
    const diff = diffSnapshot(a, b);
    expect(diff.writes).toEqual([]);
    expect(diff.deletes).toEqual([]);
  });

  it('computes incremental writes for changed entities only', () => {
    const prev = snapshot();
    const next = snapshot({ books: [book({ progress: 0.95 })] });
    const diff = diffSnapshot(prev, next);
    expect(diff.writes.map((w) => `${w.collection}/${w.id}`)).toEqual(['books/bk_1']);
    expect(diff.deletes).toEqual([]);
  });

  it('computes deletes and writes together (e.g. delete book cascades)', () => {
    const prev = snapshot();
    const next = snapshot({ books: [], copies: [], loanEvents: [] });
    const diff = diffSnapshot(prev, next);
    expect(diff.deletes).toEqual(
      expect.arrayContaining([
        { collection: 'books', id: 'bk_1' },
        { collection: 'copies', id: 'cp_1' },
        { collection: 'loans', id: 'ln_1' }
      ])
    );
  });

  it('detects settings changes', () => {
    const prev = snapshot();
    const next = snapshot({ settings: settings({ goalBooksPerMonth: 5 }) });
    const diff = diffSnapshot(prev, next);
    expect(diff.writes).toEqual([
      { collection: 'settings', id: SETTINGS_DOC_ID, data: { goalBooksPerMonth: 5, goalPagesPerMonth: 600 } }
    ]);
  });
});
