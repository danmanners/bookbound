/**
 * The one writer for app state (spec §9). Components never mutate state
 * directly — every action goes through here.
 *
 * Persistence: zustand/persist → localStorage key `bookbound-v1`,
 * envelope-versioned, with migrate() on read. Fails closed: an unreadable
 * envelope re-bootstraps to the seed rather than crashing.
 */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Envelope, Book, Copy, ShelfLocation, Settings, BookStatus, CopyStatus, Profile, ShareBy, DiscoverView } from '../lib/model';
import { SHARE_BY_OPTIONS } from '../lib/model';
import { migrate, newId, envelopeOf } from '../lib/model';
import { buildSeed } from '../lib/seed';
import type { Share, Membership } from '../lib/shares';

const STORAGE_KEY = 'bookbound-v1';

export const DEFAULT_SETTINGS: Settings = {
  goalBooksPerMonth: 1,
  goalPagesPerMonth: 500
};

function freshEnvelope() {
  const seed = buildSeed();
  // Untouched demo seed: content-only flag lives in the store, not the envelope.
  return envelopeOf({
    books: seed.books,
    copies: seed.copies,
    loanEvents: [],
    locations: seed.locations,
    discoverPool: seed.discoverPool,
    settings: DEFAULT_SETTINGS,
    dismissed: []
  });
}

function bootstrap(): Envelope {
  return freshEnvelope();
}

/* ---- actions --------------------------------------------------------- */

export interface BookboundActions {
  // books
  addBook: (input: Omit<Book, 'id' | 'createdAt'> & { id?: string }) => string;
  updateBook: (id: string, patch: Partial<Book>) => void;
  deleteBook: (id: string) => void;
  startReading: (id: string) => void;
  finishBook: (id: string) => void;
  reopenBook: (id: string) => void;
  setRating: (id: string, rating: number | null) => void;
  setProgress: (id: string, progress: number) => void;

  // copies & loans
  addCopy: (input: Omit<Copy, 'id' | 'createdAt'>) => string;
  updateCopy: (id: string, patch: Partial<Copy>) => void;
  checkout: (copyId: string, borrower: string, dueDate?: string | null) => void;
  returnCopy: (copyId: string) => void;
  markLost: (copyId: string) => void;
  deleteCopy: (id: string) => void;

  // locations
  addLocation: (input: Omit<ShelfLocation, 'id'>) => string;
  updateLocation: (id: string, patch: Partial<ShelfLocation>) => void;
  deleteLocation: (id: string) => void;

  // discovery
  dismissCard: (id: string) => void;
  addBookFromCard: (card: DiscoverView) => string | null; // returns new book id or null (already saved)
  resetDiscoverPool: () => void;

  // settings
  setGoalBooksPerMonth: (n: number) => void;
  setGoalPagesPerMonth: (n: number) => void;
  setProfile: (patch: Partial<Profile>) => void;
  setShareBy: (shareBy: ShareBy) => void;

  // maintenance
  exportJSON: () => string;
  importJSON: (raw: string) => { ok: boolean; error?: string };
  resetToDemo: () => void;
  /** Wipe untouched demo content; never touches user data or settings. */
  flushLocalDemoData: () => void;
  /**
   * Wipe all library content (books/copies/loans/locations/discover/dismissed)
   * but keep the user's settings. Used by signed-in users — resetting to the
   * demo seed would re-add fake data to their synced account.
   */
  clearLibrary: () => void;

  // library sharing (cohabitation) — live-pushed by the sharing bridge
  setShares: (shares: Share[]) => void;
  setInvited: (invites: Share[]) => void;
  setMemberships: (memberships: Membership[]) => void;
  clearSharing: () => void;
}

interface SharingState {
  shares: Share[];
  invited: Share[];
  memberships: Membership[];
}

type StoreState = Envelope & { isDemoSeed: boolean } & SharingState & BookboundActions;

export const useBookbound = create<StoreState>()(
  persist(
    (set, get) => ({
      ...bootstrap(),
      // Fresh device: content is the untouched demo seed. Cleared by the
      // first content-mutating action; flushed on account creation (sign-up).
      isDemoSeed: true,

      /* sharing — live, never persisted */
      shares: [],
      invited: [],
      memberships: [],

      /* books */
      addBook: (input) => {
        const id = input.id ?? newId('bk');
        const book: Book = {
          ...input,
          id,
          createdAt: new Date().toISOString()
        } as Book;
        set((s) => ({ isDemoSeed: false, books: [book, ...s.books] }));
        return id;
      },
      updateBook: (id, patch) =>
        set((s) => ({
          isDemoSeed: false,
          books: s.books.map((b) => (b.id === id ? { ...b, ...patch, id: b.id } : b))
        })),
      deleteBook: (id) =>
        set((s) => {
          const copyIds = new Set(s.copies.filter((c) => c.bookId === id).map((c) => c.id));
          return {
            isDemoSeed: false,
            books: s.books.filter((b) => b.id !== id),
            copies: s.copies.filter((c) => c.bookId !== id),
            loanEvents: s.loanEvents.filter((e) => !copyIds.has(e.copyId))
          };
        }),
      startReading: (id) =>
        set((s) => ({
          isDemoSeed: false,
          books: s.books.map((b) =>
            b.id === id
              ? { ...b, status: 'reading' as BookStatus, startedAt: b.startedAt ?? new Date().toISOString(), finishedAt: null }
              : b
          )
        })),
      finishBook: (id) =>
        set((s) => ({
          isDemoSeed: false,
          books: s.books.map((b) =>
            b.id === id
              ? { ...b, status: 'read' as BookStatus, progress: 1, finishedAt: new Date().toISOString() }
              : b
          )
        })),
      reopenBook: (id) =>
        set((s) => ({
          isDemoSeed: false,
          books: s.books.map((b) =>
            b.id === id ? { ...b, status: 'want' as BookStatus, finishedAt: null } : b
          )
        })),
      setRating: (id, rating) =>
        set((s) => ({ isDemoSeed: false, books: s.books.map((b) => (b.id === id ? { ...b, rating } : b)) })),
      setProgress: (id, progress) =>
        set((s) => ({
          isDemoSeed: false,
          books: s.books.map((b) => (b.id === id ? { ...b, progress: Math.max(0, Math.min(1, progress)) } : b))
        })),

      /* copies & loans */
      addCopy: (input) => {
        const id = newId('cp');
        const copy: Copy = { ...input, id, createdAt: new Date().toISOString() };
        set((s) => ({ isDemoSeed: false, copies: [...s.copies, copy] }));
        return id;
      },
      updateCopy: (id, patch) =>
        set((s) => ({ isDemoSeed: false, copies: s.copies.map((c) => (c.id === id ? { ...c, ...patch, id: c.id } : c)) })),
      checkout: (copyId, borrower, dueDate) =>
        set((s) => ({
          isDemoSeed: false,
          copies: s.copies.map((c) =>
            c.id === copyId
              ? { ...c, status: 'checked-out' as CopyStatus, borrower, dueDate: dueDate ?? null }
              : c
          ),
          loanEvents: [
            ...s.loanEvents,
            { id: newId('le'), copyId, kind: 'out', by: borrower, at: new Date().toISOString(), note: dueDate ? `due ${dueDate}` : undefined }
          ]
        })),
      returnCopy: (copyId) =>
        set((s) => ({
          isDemoSeed: false,
          copies: s.copies.map((c) =>
            c.id === copyId ? { ...c, status: 'owned' as CopyStatus, borrower: null, dueDate: null } : c
          ),
          loanEvents: [
            ...s.loanEvents,
            { id: newId('le'), copyId, kind: 'return', by: 'you', at: new Date().toISOString() }
          ]
        })),
      markLost: (copyId) =>
        set((s) => ({
          isDemoSeed: false,
          copies: s.copies.map((c) =>
            c.id === copyId ? { ...c, status: 'lost' as CopyStatus, borrower: null, dueDate: null } : c
          ),
          loanEvents: [
            ...s.loanEvents,
            { id: newId('le'), copyId, kind: 'lost', by: 'you', at: new Date().toISOString() }
          ]
        })),
      deleteCopy: (id) =>
        set((s) => ({
          isDemoSeed: false,
          copies: s.copies.filter((c) => c.id !== id),
          loanEvents: s.loanEvents.filter((e) => e.copyId !== id)
        })),

      /* locations */
      addLocation: (input) => {
        const id = newId('loc');
        set((s) => ({ isDemoSeed: false, locations: [...s.locations, { ...input, id }] }));
        return id;
      },
      updateLocation: (id, patch) =>
        set((s) => ({ isDemoSeed: false, locations: s.locations.map((l) => (l.id === id ? { ...l, ...patch, id: l.id } : l)) })),
      deleteLocation: (id) =>
        set((s) => ({
          isDemoSeed: false,
          locations: s.locations.filter((l) => l.id !== id),
          copies: s.copies.filter((c) => c.locationId !== id)
        })),

      /* discovery */
      dismissCard: (id) =>
        set((s) => ({ isDemoSeed: false, dismissed: [...new Set([...s.dismissed, id])] })),
      addBookFromCard: (card) => {
        const s = get();
        const already = s.books.some((b) => b.title === card.title && b.author === card.author);
        if (already) {
          set((st) => ({ isDemoSeed: false, dismissed: [...new Set([...st.dismissed, card.id])] }));
          return null;
        }
        // Seed cards keep fictional metadata (they're the guest demo);
        // real readark cards carry only honest real fields — genre from
        // subgenres, unknown year/pages instead of invented ones.
        const isSeed = card.source === 'seed';
        const id = get().addBook({
          title: card.title,
          author: card.author,
          genre: isSeed ? 'Romance' : (card.subgenres[0] ?? 'Romance'),
          year: card.year ?? 0,
          pages: isSeed ? 320 : 0, // seed: fictional placeholder; real: unknown
          tropes: card.tropes,
          cover: { palette: 'wine', ornament: 'band', initials: card.title.slice(0, 2).toUpperCase() },
          status: 'want',
          rating: null,
          review: '',
          notes: '',
          progress: 0,
          startedAt: null,
          finishedAt: null,
          timesRead: 0,
          spice: card.spice,
          contentWarnings: [],
          isbn: null
        });
        set((st) => ({ isDemoSeed: false, dismissed: [...new Set([...st.dismissed, card.id])] }));
        return id;
      },
      resetDiscoverPool: () => set(() => ({ isDemoSeed: true, discoverPool: buildSeed().discoverPool, dismissed: [] })),

      /* settings */
      setGoalBooksPerMonth: (n) => set((s) => ({ settings: { ...s.settings, goalBooksPerMonth: Math.max(0, n) } })),
      setGoalPagesPerMonth: (n) => set((s) => ({ settings: { ...s.settings, goalPagesPerMonth: Math.max(0, n) } })),
      setProfile: (patch) =>
        set((s) => {
          const firstName = (patch.firstName ?? s.settings.profile?.firstName ?? '').trim().slice(0, 60);
          const lastName = (patch.lastName ?? s.settings.profile?.lastName ?? '').trim().slice(0, 60);
          const rawHandle = (patch.handle ?? s.settings.profile?.handle ?? '').trim().toLowerCase().replace(/^@/, '');
          const handle = (rawHandle || '').replace(/[^a-z0-9_-]/g, '').slice(0, 30);
          const clear = !firstName && !lastName && !handle;
          return { settings: { ...s.settings, profile: clear ? undefined : { firstName, lastName: lastName || undefined, handle: handle || undefined } } };
        }),
      setShareBy: (shareBy) =>
        set((s) => ({
          settings: { ...s.settings, shareBy: SHARE_BY_OPTIONS.includes(shareBy) ? shareBy : 'fullName' }
        })),

      /* maintenance */
      exportJSON: () => {
        const s = get();
        return JSON.stringify(
          {
            version: s.version,
            exportedAt: new Date().toISOString(),
            books: s.books,
            copies: s.copies,
            loanEvents: s.loanEvents,
            locations: s.locations,
            discoverPool: s.discoverPool,
            settings: s.settings,
            dismissed: s.dismissed
          },
          null,
          2
        );
      },
      importJSON: (raw) => {
        try {
          const parsed = JSON.parse(raw);
          const envelope = migrate(parsed);
          if (!envelope) return { ok: false, error: 'Not a Bookbound export — version or shape mismatch.' };
          set({ ...envelope, isDemoSeed: false });
          return { ok: true };
        } catch {
          return { ok: false, error: 'Could not parse JSON.' };
        }
      },
      resetToDemo: () =>
        set((state) => {
          const envelope = freshEnvelope();
          // Keep the user's identity (goals are content, the profile is not).
          return { isDemoSeed: true, ...envelope, settings: { ...envelope.settings, profile: state.settings.profile } };
        }),
      flushLocalDemoData: () =>
        set((s) => ({
          isDemoSeed: false,
          books: [],
          copies: [],
          loanEvents: [],
          locations: [],
          discoverPool: [],
          dismissed: [],
          // Keep the user's settings — flushing is about content, not goals.
          settings: s.settings
        })),
      clearLibrary: () =>
        set((s) => ({
          isDemoSeed: false,
          books: [],
          copies: [],
          loanEvents: [],
          locations: [],
          discoverPool: [],
          dismissed: [],
          // Keep the user's settings — clearing is about content, not goals.
          settings: s.settings
        })),

      /* sharing — live-pushed by the sharing bridge */
      setShares: (shares) => set({ shares }),
      setInvited: (invites) => set({ invited: invites }),
      setMemberships: (memberships) => set({ memberships }),
      clearSharing: () => set({ shares: [], invited: [], memberships: [] })
    }),
    {
      name: STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        version: 1,
        isDemoSeed: state.isDemoSeed,
        books: state.books,
        copies: state.copies,
        loanEvents: state.loanEvents,
        locations: state.locations,
        discoverPool: state.discoverPool,
        settings: state.settings,
        dismissed: state.dismissed
      }),
      migrate: (persisted) => {
        const m = migrate(persisted as Envelope);
        // Legacy envelopes carry no demo flag — treat their content as the
        // user's real data (never flush). Fresh devices bootstrap with
        // isDemoSeed: true instead.
        return m ? { ...m, isDemoSeed: false } : { ...bootstrap(), isDemoSeed: true };
      }
    }
  )
);

/* ---- derived selectors (pure, testable) ------------------------------ */

export function useBooks() {
  return useBookbound((s) => s.books);
}

export function useBook(id: string | undefined) {
  const books = useBookbound((s) => s.books);
  return id ? books.find((b) => b.id === id) : undefined;
}

export function useCopies() {
  return useBookbound((s) => s.copies);
}

export function useLoanEvents() {
  return useBookbound((s) => s.loanEvents);
}

export function useLocations() {
  return useBookbound((s) => s.locations);
}

export function useDiscoverPool() {
  const pool = useBookbound((s) => s.discoverPool);
  const dismissed = useBookbound((s) => s.dismissed);
  return pool.filter((c) => !dismissed.includes(c.id));
}

export function useSettings() {
  return useBookbound((s) => s.settings);
}

export function useCurrentLoan(copyId: string) {
  return useBookbound((s) => s.loanEvents.filter((e) => e.copyId === copyId).sort((a, b) => b.at.localeCompare(a.at)));
}

export { todayISO } from '../lib/model';
