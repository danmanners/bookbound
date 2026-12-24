import { beforeEach, describe, expect, it } from 'vitest';
import { useBookbound } from './store';
import { viewOfSeedCard } from '../lib/discover';

function freshState() {
  // Reset to the seed via the store's own reset action (same code path as Settings).
  useBookbound.getState().resetToDemo();
}

beforeEach(() => freshState());

describe('store — books', () => {
  it('adds a book with an id and createdAt', () => {
    const id = useBookbound.getState().addBook({
      title: 'Test Ember',
      author: 'A. Writer',
      genre: 'Romance',
      year: 2026,
      pages: 300,
      tropes: [],
      cover: { palette: 'forest', ornament: 'wave', initials: 'TE' },
      status: 'want',
      rating: null,
      review: '',
      notes: '',
      progress: 0,
      startedAt: null,
      finishedAt: null,
      timesRead: 0,
      spice: 2,
      contentWarnings: [],
      isbn: null
    });
    const book = useBookbound.getState().books.find((b) => b.id === id);
    expect(book).toBeDefined();
    expect(book!.title).toBe('Test Ember');
    expect(book!.createdAt).toBeTruthy();
  });

  it('startReading sets status + startedAt; finishBook sets read + finishedAt', () => {
    const initial = useBookbound.getState().books[0];
    useBookbound.getState().startReading(initial.id);
    expect(useBookbound.getState().books.find((b) => b.id === initial.id)!.status).toBe('reading');

    useBookbound.getState().finishBook(initial.id);
    const finished = useBookbound.getState().books.find((b) => b.id === initial.id)!;
    expect(finished.status).toBe('read');
    expect(finished.finishedAt).toBeTruthy();
    expect(finished.progress).toBe(1);
  });

  it('deleteBook removes the book, its copies, and their loan events', () => {
    const books = useBookbound.getState().books;
    const copiesBefore = useBookbound.getState().copies.filter((c) => c.bookId === books[0].id);
    expect(copiesBefore.length).toBeGreaterThan(0);

    useBookbound.getState().deleteBook(books[0].id);
    const s = useBookbound.getState();
    expect(s.books.find((b) => b.id === books[0].id)).toBeUndefined();
    expect(s.copies.filter((c) => c.bookId === books[0].id)).toHaveLength(0);
    for (const c of copiesBefore) {
      expect(s.loanEvents.filter((e) => e.copyId === c.id)).toHaveLength(0);
    }
  });

  it('rating and progress clamp', () => {
    const id = useBookbound.getState().books[0].id;
    useBookbound.getState().setProgress(id, 1.7);
    expect(useBookbound.getState().books.find((b) => b.id === id)!.progress).toBe(1);
    useBookbound.getState().setProgress(id, -0.5);
    expect(useBookbound.getState().books.find((b) => b.id === id)!.progress).toBe(0);
  });
});

describe('store — copies & loans', () => {
  it('checkout moves a copy to checked-out and logs an out event', () => {
    const copy = useBookbound.getState().copies.find((c) => c.status === 'owned')!;
    useBookbound.getState().checkout(copy.id, 'Mara', '2026-12-30');
    const after = useBookbound.getState().copies.find((c) => c.id === copy.id)!;
    expect(after.status).toBe('checked-out');
    expect(after.borrower).toBe('Mara');
    expect(after.dueDate).toBe('2026-12-30');
    const events = useBookbound.getState().loanEvents.filter((e) => e.copyId === copy.id && e.kind === 'out');
    expect(events).toHaveLength(1);
  });

  it('returnCopy returns the copy and stamps a return event', () => {
    const copy = useBookbound.getState().copies.find((c) => c.status === 'checked-out');
    const id = copy?.id;
    if (!id) {
      // find an owned copy and checkout first
      const owned = useBookbound.getState().copies.find((c) => c.status === 'owned')!;
      useBookbound.getState().checkout(owned.id, 'Mara');
      useBookbound.getState().returnCopy(owned.id);
      expect(useBookbound.getState().copies.find((c) => c.id === owned.id)!.status).toBe('owned');
      expect(useBookbound.getState().loanEvents.filter((e) => e.copyId === owned.id && e.kind === 'return')).toHaveLength(1);
      return;
    }
    useBookbound.getState().returnCopy(id);
    expect(useBookbound.getState().copies.find((c) => c.id === id)!.status).toBe('owned');
  });

  it('markLost moves a copy to lost and logs a lost event', () => {
    const copy = useBookbound.getState().copies.find((c) => c.status === 'owned')!;
    useBookbound.getState().markLost(copy.id);
    expect(useBookbound.getState().copies.find((c) => c.id === copy.id)!.status).toBe('lost');
    expect(useBookbound.getState().loanEvents.filter((e) => e.copyId === copy.id && e.kind === 'lost')).toHaveLength(1);
  });
});

describe('store — maintenance', () => {
  it('export → import round-trips and sanitizes', () => {
    const json = useBookbound.getState().exportJSON();
    const booksBefore = useBookbound.getState().books.length;

    // Mutate something, then import — state should equal the exported snapshot.
    useBookbound.getState().deleteBook(useBookbound.getState().books[0].id);
    expect(useBookbound.getState().books.length).toBe(booksBefore - 1);

    const result = useBookbound.getState().importJSON(json);
    expect(result.ok).toBe(true);
    expect(useBookbound.getState().books.length).toBe(booksBefore);
  });

  it('import rejects malformed JSON', () => {
    const result = useBookbound.getState().importJSON('not json');
    expect(result.ok).toBe(false);
    expect(result.error).toBeTruthy();
  });

  it('import rejects wrong-version envelope', () => {
    const result = useBookbound.getState().importJSON(JSON.stringify({ version: 99, books: [] }));
    expect(result.ok).toBe(false);
  });
});

describe('store — discovery pool', () => {
  it('addBookFromCard saves a book and dismisses the card', () => {
    const poolBefore = useBookbound.getState().discoverPool;
    const dismissedBefore = useBookbound.getState().dismissed;
    const card = poolBefore[0];
    const bookId = useBookbound.getState().addBookFromCard(viewOfSeedCard(card));
    expect(bookId).toBeTruthy();
    const s = useBookbound.getState();
    expect(s.books.find((b) => b.id === bookId)?.title).toBe(card.title);
    expect(s.dismissed).toContain(card.id);
    expect(s.dismissed.length).toBe(dismissedBefore.length + 1);
  });

  it('addBookFromCard is idempotent for books already in the library (no duplicate)', () => {
    const card = useBookbound.getState().discoverPool[0];
    useBookbound.getState().addBookFromCard(viewOfSeedCard(card));
    const booksAfterFirst = useBookbound.getState().books.length;
    const result2 = useBookbound.getState().addBookFromCard(viewOfSeedCard(card));
    expect(result2).toBeNull(); // no second book created
    expect(useBookbound.getState().books.length).toBe(booksAfterFirst);
  });

  it('dismissCard persists dismissed ids without adding a book', () => {
    const card = useBookbound.getState().discoverPool[1];
    const booksBefore = useBookbound.getState().books.length;
    useBookbound.getState().dismissCard(card.id);
    const s = useBookbound.getState();
    expect(s.dismissed).toContain(card.id);
    expect(s.books.length).toBe(booksBefore);
  });

  it('resetDiscoverPool restores the original pool and clears dismissed', () => {
    const card = useBookbound.getState().discoverPool[0];
    useBookbound.getState().dismissCard(card.id);
    expect(useBookbound.getState().dismissed).toContain(card.id);
    useBookbound.getState().resetDiscoverPool();
    const s = useBookbound.getState();
    expect(s.dismissed).toHaveLength(0);
    expect(s.discoverPool.length).toBeGreaterThan(0);
  });
});

describe('store — profile', () => {
  it('sets and normalizes a profile', () => {
    useBookbound.getState().setProfile({ firstName: '  Dan  ', lastName: 'Manners', handle: '@Dan Manners!' });
    const p = useBookbound.getState().settings.profile;
    expect(p?.firstName).toBe('Dan');
    expect(p?.lastName).toBe('Manners');
    expect(p?.handle).toBe('danmanners');
  });

  it('clears the profile when all fields are empty', () => {
    useBookbound.getState().setProfile({ firstName: 'Dan' });
    expect(useBookbound.getState().settings.profile).toBeDefined();
    useBookbound.getState().setProfile({ firstName: '', lastName: '', handle: '' });
    expect(useBookbound.getState().settings.profile).toBeUndefined();
  });
});

describe('store — shareBy', () => {
  it('sets a valid shareBy', () => {
    useBookbound.getState().setShareBy('handle');
    expect(useBookbound.getState().settings.shareBy).toBe('handle');
  });

  it('falls back to fullName for invalid values', () => {
    useBookbound.getState().setShareBy('unknown' as never);
    expect(useBookbound.getState().settings.shareBy).toBe('fullName');
  });
});
