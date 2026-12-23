import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { newId } from '../lib/model';
import { Flame, ScanLine, Loader2, AlertTriangle, Trash2, Search } from 'lucide-react';
import { useBookbound } from '../store/store';
import type { Book, BookStatus, CopyCondition, ShelfLocation, SpiceLevel, Trope } from '../lib/model';
import { shareAddBook, shareUpdateBook, shareDeleteBook, shareAddCopy, getSharedLocations } from '../lib/shared';
import { TROPES, SPICE_LEVELS, BOOK_STATUSES, BOOK_STATUS_LABEL, CONTENT_WARNINGS } from '../lib/model';
import { isValidISBN13, isISBN10 } from '../lib/isbn';
import { lookupISBN } from '../lib/lookup';
import { lookupSpice, defaultSpiceDeps, type SpiceData } from '../lib/spice';
import { compressCoverImage } from '../lib/coverImage';
import Sheet from './Sheet';
import ScanBarcodeSheet from './ScanBarcodeSheet';
import RatingStars from './RatingStars';
import Cover from './Cover';

const PALETTES = ['coal', 'forest', 'wine', 'sunset', 'ocean', 'plum', 'amber', 'sage'] as const;

function hashInitials(title: string): string {
  const words = title.trim().split(/\s+/).filter(Boolean);
  return (words.slice(0, 2).map((w) => w[0]).join('') || 'BB').toUpperCase();
}

function paletteFor(title: string): string {
  let h = 0;
  for (let i = 0; i < title.length; i++) h = (h * 31 + title.charCodeAt(i)) | 0;
  return PALETTES[Math.abs(h) % PALETTES.length];
}

function coverFor(title: string): Book['cover'] {
  return { palette: paletteFor(title), ornament: ['wave', 'leaf', 'star', 'dots', 'band', 'ring'][Math.abs([...title].reduce((a, c) => a + c.charCodeAt(0), 0)) % 6] as Book['cover']['ornament'], initials: hashInitials(title) };
}

interface FormState {
  title: string;
  author: string;
  genre: string;
  year: string;
  pages: string;
  tropes: Trope[];
  spice: SpiceLevel | null;
  contentWarnings: string[];
  status: BookStatus;
  rating: number | null;
  review: string;
  notes: string;
  isbn: string;
  progress: number;
  /** Compressed data URL stored with the book — set via the cover preview. */
  coverImage: string | null;
}

function toFormState(book: Book | null): FormState {
  if (!book) {
    return {
      title: '', author: '', genre: '', year: '',
      pages: '', tropes: [], spice: null, contentWarnings: [], status: 'want',
      rating: null, review: '', notes: '', isbn: '', progress: 0,
      coverImage: null
    };
  }
  return {
    title: book.title, author: book.author, genre: book.genre,
    year: String(book.year), pages: book.pages ? String(book.pages) : '',
    tropes: [...book.tropes] as Trope[], spice: book.spice,
    contentWarnings: [...book.contentWarnings], status: book.status,
    rating: book.rating, review: book.review, notes: book.notes,
    isbn: book.isbn ?? '', progress: book.progress,
    coverImage: book.coverImage ?? null
  };
}

function activeLocationsFor(remote: ShelfLocation[] | undefined, local: ShelfLocation[]): ShelfLocation[] {
  const source = remote ?? local;
  return source.filter((l) => l.id);
}

interface BookFormSheetProps {
  open: boolean;
  onClose: () => void;
  book: Book | null; // null = new book
  /** When set — writes to this owner's library (shared) instead of the local store. */
  remoteOwnerId?: string;
  /** Locations in the remote library — for the "add to shelf" picker. */
  remoteLocations?: ShelfLocation[];
  /** When set — the new-book form shows a picker to choose WHICH library to
   * add to ("My library" + each shared Librarian library). */
  addTargets?: { ownerId: string; label: string }[];
}

export default function BookFormSheet({ open, onClose, book, remoteOwnerId, remoteLocations, addTargets }: BookFormSheetProps) {
  const addBook = useBookbound((s) => s.addBook);
  const updateBook = useBookbound((s) => s.updateBook);
  const deleteBook = useBookbound((s) => s.deleteBook);
  const addCopy = useBookbound((s) => s.addCopy);
  const locations = useBookbound((s) => s.locations);
  const [form, setForm] = useState<FormState>(() => toFormState(book));
  const [shelfId, setShelfId] = useState<string>('');
  const [copyCondition, setCopyCondition] = useState<CopyCondition>('good');
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Library picker — the new-book form lets the owner choose WHICH library
  // to add to. Selecting a shared library fetches that library's shelves.
  const [selectedTarget, setSelectedTarget] = useState<string>(remoteOwnerId ?? 'local');
  const [pickerLocations, setPickerLocations] = useState<ShelfLocation[] | undefined>(remoteLocations);
  const [pickerBusy, setPickerBusy] = useState(false);
  const [pickerError, setPickerError] = useState<string | null>(null);

  const effectiveOwnerId = book === null && addTargets ? (selectedTarget === 'local' ? undefined : selectedTarget) : remoteOwnerId;
  const effectiveLocations = book === null && addTargets ? (selectedTarget === 'local' ? undefined : pickerLocations) : remoteLocations;

  const chooseTarget = async (ownerId: string) => {
    setSelectedTarget(ownerId);
    setPickerError(null);
    setShelfId('');
    if (ownerId === 'local') {
      setPickerLocations(undefined);
      return;
    }
    setPickerBusy(true);
    try {
      const locs = await getSharedLocations(ownerId);
      setPickerLocations(locs);
    } catch (err) {
      setPickerError(err instanceof Error ? err.message : String(err));
      setPickerLocations(undefined);
    } finally {
      setPickerBusy(false);
    }
  };

  const activeLocations = useMemo(() => activeLocationsFor(effectiveLocations, locations), [effectiveLocations, locations]);
  const [scanning, setScanning] = useState(false);
  const [isbnError, setIsbnError] = useState<string | null>(null);
  const [lookupNote, setLookupNote] = useState<string | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [spiceLookupBusy, setSpiceLookupBusy] = useState(false);
  const [spiceResult, setSpiceResult] = useState<SpiceData | null>(null);
  const [spiceLookupError, setSpiceLookupError] = useState<string | null>(null);
  // Scroll the banner into view once a lookup lands — the sheet content
  // scrolls and the sticky footer can cover the strip.
  const spiceStatusRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!spiceResult && !spiceLookupError) return;
    const el = spiceStatusRef.current;
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [spiceResult, spiceLookupError]);

  const toggleTrope = (t: Trope) =>
    setForm((f) => ({
      ...f,
      tropes: f.tropes.includes(t) ? f.tropes.filter((x) => x !== t) : [...f.tropes, t]
    }));

  const toggleWarning = (w: string) =>
    setForm((f) => ({
      ...f,
      contentWarnings: f.contentWarnings.includes(w) ? f.contentWarnings.filter((x) => x !== w) : [...f.contentWarnings, w]
    }));

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const runLookup = useCallback(async (isbn: string) => {
    setForm((f) => ({ ...f, isbn }));
    setLookupNote(null);

    if (!isValidISBN13(isbn) && !isISBN10(isbn)) {
      setIsbnError('This ISBN checksum is invalid — double-check the barcode or type it manually.');
      return;
    }
    setIsbnError(null);
    setLookupBusy(true);
    setLookupNote(null);
    try {
      const meta = await lookupISBN(isbn);
      if (meta) {
        setForm((f) => ({
          ...f,
          title: f.title || meta.title,
          author: f.author || meta.author,
          genre: f.genre || meta.genre || '',
          year: f.year || String(meta.year ?? ''),
          isbn: meta.isbn
        }));
        setLookupNote(`Found: ${meta.title}${meta.author ? ` — ${meta.author}` : ''}${meta.genre ? ` · ${meta.genre}` : ''}.`);
      } else {
        setLookupNote('Could not find metadata — the title/author are left for you to fill in.');
      }
    } catch {
      setLookupNote('Could not find metadata — the title/author are left for you to fill in.');
    } finally {
      setLookupBusy(false);
    }
  }, []);

  const handleScanned = useCallback((isbn: string) => {
    setScanning(false);
    void runLookup(isbn);
  }, [runLookup]);

  const handleLookup = useCallback(() => {
    void runLookup(form.isbn);
  }, [runLookup, form.isbn]);

  // Spice lookup — real ratings from the readark API, cached permanently
  // per title so the API is only hit on a cache miss (~1 request / second).
  const runSpiceLookup = useCallback(async () => {
    const title = form.title.trim();
    if (!title || spiceLookupBusy) return;
    setSpiceLookupBusy(true);
    setSpiceLookupError(null);
    setSpiceResult(null);
    try {
      const data = await lookupSpice(title, form.author.trim() || null, defaultSpiceDeps());
      if (data) setSpiceResult(data);
      else setSpiceLookupError('No rating found for this title — the manual picker above is still right there.');
    } catch {
      setSpiceLookupError('The spice lookup failed — check your connection and try again.');
    } finally {
      setSpiceLookupBusy(false);
    }
  }, [form.title, form.author, spiceLookupBusy]);

  const applySpice = useCallback(() => {
    if (!spiceResult) return;
    setForm((f) => ({ ...f, spice: spiceResult.spice ?? f.spice }));
    setSpiceResult(null);
  }, [spiceResult]);

  // The preview image for a valid ISBN — derived from the ISBN itself so it
  // works even when the archive.org doc has no cover.
  const previewUrl = useMemo(() => {
    const clean = form.isbn.replace(/[^0-9X]/gi, '').toUpperCase();
    if (clean.length !== 13 && clean.length !== 10) return null;
    return `https://covers.openlibrary.org/b/isbn/${clean}-M.jpg`;
  }, [form.isbn]);

  const [savingCover, setSavingCover] = useState(false);
  const [coverNote, setCoverNote] = useState<string | null>(null);
  const saveCover = useCallback(async () => {
    if (!previewUrl || savingCover) return;
    setSavingCover(true);
    setCoverNote(null);
    try {
      const dataUrl = await compressCoverImage(previewUrl);
      if (dataUrl) {
        setForm((f) => ({ ...f, coverImage: dataUrl }));
        setCoverNote(null);
      } else {
        setCoverNote('Could not download the cover — kept the generated cover instead.');
      }
    } finally {
      setSavingCover(false);
    }
  }, [previewUrl, savingCover]);

  const canSave = form.title.trim().length > 0 && (!form.isbn || isValidISBN13(form.isbn) || isISBN10(form.isbn));
  const fullCover = useMemo(() => coverFor(form.title || 'Book'), [form.title]);

  const submit = async () => {
    if (!canSave || submitting) return;
    setSubmitting(true);
    setSaveError(null);
    const year = Number(form.year);
    const pages = Number(form.pages);
    const common = {
      title: form.title.trim(),
      author: form.author.trim(),
      genre: form.genre.trim() || 'Uncategorized',
      year: Number.isFinite(year) && year > 0 ? year : new Date().getFullYear(),
      pages: Number.isFinite(pages) && pages > 0 ? pages : 0,
      tropes: form.tropes,
      status: form.status,
      rating: form.rating,
      review: form.review,
      notes: form.notes,
      progress: form.progress,
      spice: form.spice,
      contentWarnings: form.contentWarnings,
      isbn: form.isbn && (isValidISBN13(form.isbn) || isISBN10(form.isbn)) ? form.isbn.replace(/[^0-9X]/gi, '').toUpperCase() : null,
      cover: book?.cover ?? fullCover,
      coverImage: form.coverImage
    };

    // Distant library — writes go through the shared adapter.
    if (effectiveOwnerId) {
      const bookId = book?.id ?? newId('bk');
      try {
        if (book) {
          const r = await shareUpdateBook(effectiveOwnerId, book.id, common);
          if (!r.ok) { setSaveError(r.error ?? 'Could not save the book.'); return; }
        } else {
          const r = await shareAddBook(effectiveOwnerId, {
            ...common,
            id: bookId,
            createdAt: new Date().toISOString(),
            startedAt: form.status === 'reading' ? new Date().toISOString() : null,
            finishedAt: null,
            timesRead: 0
          });
          if (!r.ok) { setSaveError(r.error ?? 'Could not add the book.'); return; }
          if (shelfId) {
            const rCopy = await shareAddCopy(effectiveOwnerId, {
              id: newId('cp'),
              bookId,
              locationId: shelfId,
              condition: copyCondition,
              status: 'owned',
              borrower: null,
              dueDate: null,
              createdAt: new Date().toISOString()
            });
            if (!rCopy.ok) { setSaveError(rCopy.error ?? 'Book added, but the copy could not be placed on the shelf.'); return; }
          }
        }
      } finally {
        setSubmitting(false);
      }
      onClose();
      return;
    }

    try {
      if (book) {
        updateBook(book.id, common);
      } else {
        const newId = addBook({
          ...common,
          startedAt: form.status === 'reading' ? new Date().toISOString() : null,
          finishedAt: null,
          timesRead: 0
        });
        if (shelfId) {
          addCopy({
            bookId: newId,
            locationId: shelfId,
            condition: copyCondition,
            status: 'owned',
            borrower: null,
            dueDate: null
          });
        }
      }
    } finally {
      setSubmitting(false);
    }
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title={book ? 'Edit book' : 'Add a book'} tall>
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        {/* library picker — new books on a shared library */}
        {book === null && addTargets && (
          <div className="rounded-2xl border border-caramel/50 bg-caramel/5 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-ink-soft">Add to</p>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => void chooseTarget('local')}
                aria-pressed={selectedTarget === 'local'}
                className={`flex h-11 items-center justify-between gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors ${selectedTarget === 'local' ? 'border-mocha bg-mocha text-cream' : 'border-line bg-surface text-ink hover:bg-ink/5'}`}
              >
                My library
              </button>
              {addTargets.map((t) => (
                <button
                  key={t.ownerId}
                  type="button"
                  onClick={() => void chooseTarget(t.ownerId)}
                  aria-pressed={selectedTarget === t.ownerId}
                  disabled={pickerBusy && selectedTarget === t.ownerId}
                  className={`flex h-11 items-center justify-between gap-2 rounded-xl border px-3 text-sm font-semibold transition-colors disabled:opacity-50 ${selectedTarget === t.ownerId ? 'border-mocha bg-mocha text-cream' : 'border-line bg-surface text-ink hover:bg-ink/5'}`}
                >
                  <span className="truncate">{t.label}</span>
                  {selectedTarget === t.ownerId && pickerBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                </button>
              ))}
            </div>
            {pickerError && <p className="mt-2 text-xs font-medium text-danger" role="alert">{pickerError}</p>}
          </div>
        )}

        {/* cover + title row */}
        <div className="flex items-start gap-4">
          {form.coverImage ? (
            <img
              src={form.coverImage}
              alt={`Cover: ${form.title || 'Book'}`}
              className="h-24 w-[69px] shrink-0 rounded-xl border border-line object-cover shadow-card"
              style={{ width: '69px' }}
            />
          ) : (
            <Cover spec={book?.cover ?? fullCover} size={88} />
          )}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <label className="text-sm">
              <span className="mb-1 block text-xs font-semibold tracking-wide text-ink-soft uppercase">Title *</span>
              <input
                value={form.title}
                onChange={(e) => setField('title', e.target.value)}
                placeholder="The Honey Jar"
                className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-base font-semibold text-ink focus:border-caramel"
                required
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-xs font-semibold tracking-wide text-ink-soft uppercase">Author</span>
              <input
                value={form.author}
                onChange={(e) => setField('author', e.target.value)}
                placeholder="Author name"
                className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
              />
            </label>
          </div>
        </div>

        {/* genre / year / pages */}
        <div className="grid grid-cols-[1.8fr_0.7fr_0.9fr] gap-2">
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Genre</span>
            <input
              value={form.genre}
              onChange={(e) => setField('genre', e.target.value)}
              placeholder="Romance, Fiction, Essays…"
              className="w-full rounded-xl border border-line bg-raised px-2.5 py-2 text-sm text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Year</span>
            <input
              value={form.year}
              onChange={(e) => setField('year', e.target.value.replace(/[^0-9]/g, '').slice(0, 4))}
              inputMode="numeric"
              className="w-full rounded-xl border border-line bg-raised px-2.5 py-2 text-sm text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Pages</span>
            <input
              value={form.pages}
              onChange={(e) => setField('pages', e.target.value.replace(/[^0-9]/g, '').slice(0, 5))}
              inputMode="numeric"
              className="w-full rounded-xl border border-line bg-raised px-2.5 py-2 text-sm text-ink focus:border-caramel"
            />
          </label>
        </div>

        {/* cover preview from the ISBN */}
        {previewUrl ? (
          <div className="rounded-xl border border-line bg-raised/60 p-3">
            <div className="flex items-center gap-3">
              <img
                src={previewUrl}
                alt="Cover preview"
                loading="lazy"
                className="h-20 w-[58px] shrink-0 rounded-lg border border-line object-cover"
                onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="text-xs font-semibold text-ink-soft uppercase">Cover preview</p>
                {form.coverImage ? (
                  <p className="text-xs font-medium text-sage">Cover saved with this book.</p>
                ) : (
                  <p className="text-xs text-ink-soft">Download a compressed copy to keep with the book (works offline).</p>
                )}
                <button
                  type="button"
                  onClick={() => void saveCover()}
                  disabled={savingCover}
                  className="inline-flex h-9 w-fit items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-caramel hover:text-caramel disabled:opacity-50"
                >
                  {savingCover ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                  {savingCover ? 'Downloading…' : form.coverImage ? 'Replace cover' : 'Save cover'}
                </button>
              </div>
            </div>
            {coverNote ? <p className="mt-2 text-xs font-medium text-caramel">{coverNote}</p> : null}
          </div>
        ) : null}

        {/* isbn */}
        <div className="rounded-xl border border-line bg-raised/60 p-3">
          <div className="flex items-end gap-2">
            <label className="flex-1 text-xs">
              <span className="mb-1 block font-semibold text-ink-soft">ISBN-13</span>
              <input
                value={form.isbn}
                onChange={(e) => {
                  setField('isbn', e.target.value);
                  setIsbnError(null);
                }}
                placeholder="978…"
                inputMode="numeric"
                className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-sm tracking-wide text-ink focus:border-caramel"
              />
            </label>
            <button
              type="button"
              onClick={handleLookup}
              disabled={lookupBusy || !form.isbn.trim()}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-caramel hover:text-caramel disabled:opacity-50"
              title="Look up metadata for the ISBN"
            >
              {lookupBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              Look up
            </button>
            <button
              type="button"
              onClick={() => setScanning(true)}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-caramel hover:text-caramel"
            >
              <ScanLine className="h-4 w-4" /> Scan
            </button>
          </div>
          {isbnError ? (
            <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-danger">
              <AlertTriangle className="h-3.5 w-3.5" /> {isbnError}
            </p>
          ) : null}
          {lookupBusy ? (
            <p className="mt-2 flex items-center gap-2 text-xs font-medium text-caramel">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Looking up metadata…
            </p>
          ) : lookupNote ? (
            <p className="mt-2 text-xs font-medium text-sage">{lookupNote}</p>
          ) : null}
        </div>

        {/* status segmented */}
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold tracking-wide text-ink-soft uppercase">Status</legend>
          <div className="grid grid-cols-4 gap-1 rounded-xl border border-line bg-surface p-1">
            {BOOK_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setField('status', s)}
                className={`h-10 rounded-lg text-[11px] font-semibold transition-all ${
                  form.status === s ? 'bg-mocha text-cream shadow-sm' : 'text-ink-soft hover:bg-ink/5'
                }`}
                aria-pressed={form.status === s}
              >
                {BOOK_STATUS_LABEL[s]}
              </button>
            ))}
          </div>
        </fieldset>

        {/* rating */}
        <div className="flex items-center justify-between rounded-xl border border-line bg-raised/60 px-3 py-2">
          <span className="text-xs font-semibold text-ink-soft uppercase tracking-wide">Rating</span>
          <RatingStars value={form.rating} onChange={(v) => setField('rating', v)} />
        </div>

        {/* spice picker (romance) */}
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold tracking-wide text-ink-soft uppercase">
            Spice <span className="font-normal normal-case text-ink-soft/80">(romance only)</span>
          </legend>

          {/* The picker — the primary control, always visible at the top */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setField('spice', null)}
              aria-label="Not romance"
              className={`rounded-full px-2.5 py-1.5 text-xs font-semibold transition-all ${
                form.spice === null ? 'bg-mocha text-cream shadow-sm' : 'border border-line bg-surface text-ink-soft hover:bg-ink/5'
              }`}
              aria-pressed={form.spice === null}
            >
              🫑
            </button>
            {SPICE_LEVELS.map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setField('spice', lvl)}
                title={`${lvl}/5`}
                aria-pressed={form.spice === lvl}
                aria-label={`Spice level ${lvl} of 5`}
                className={`flex h-10 items-center gap-1 rounded-full border px-2.5 transition-all ${
                  form.spice === lvl
                    ? 'border-flame bg-flame/15 text-flame shadow-sm'
                    : 'border-line bg-surface text-ink-soft hover:border-flame/40'
                }`}
              >
                <Flame className={`h-3.5 w-3.5 ${form.spice === lvl ? 'fill-flame' : ''}`} color={form.spice === lvl ? 'var(--color-flame)' : 'currentColor'} />
                <span className="text-xs font-semibold">{lvl}</span>
              </button>
            ))}
          </div>

          {/* The lookup — real rating from readark.app, cached permanently */}
          <div className="mt-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => void runSpiceLookup()}
              disabled={spiceLookupBusy || !form.title.trim()}
              className="flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:border-flame hover:text-flame disabled:opacity-50"
              title={form.title.trim() ? 'Look up the real spice rating for this title (cached permanently — readark.app)' : 'Enter a title first'}
            >
              {spiceLookupBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Flame className="h-3.5 w-3.5" />}
              {spiceLookupBusy ? 'Looking up…' : 'Look up spice'}
            </button>
            <a
              href="https://readark.app/developers/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-medium text-ink-soft underline decoration-dotted underline-offset-2 hover:text-caramel"
              title="Spice ratings via Readark — free data, cached per title"
            >
              via readark.app
            </a>
          </div>

          {/* Result banner + error — below the lookup, never above the picker */}
          <div ref={spiceStatusRef}>
          {spiceResult ? (
            <div className="mt-2 rounded-xl border border-flame/40 bg-flame/10 p-3" role="status">
              <p className="text-xs font-semibold text-ink">
                Readark rates <span className="text-flame">{spiceResult.title}</span>
                {spiceResult.author ? ` by ${spiceResult.author}` : ''}
                {' — '}
                <span className="text-flame">{spiceResult.spice != null ? `${spiceResult.spice}/5 spice` : 'not rated yet'}</span>
              </p>
              <div className="mt-2 flex items-center gap-2">
                {spiceResult.spice != null && (
                  <button
                    type="button"
                    onClick={applySpice}
                    className="flex h-9 items-center gap-1.5 rounded-xl bg-mocha px-3 text-xs font-semibold text-cream transition-colors hover:bg-mocha/90"
                  >
                    Apply {spiceResult.spice}/5
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSpiceResult(null)}
                  className="flex h-9 items-center rounded-xl border border-line px-3 text-xs font-semibold text-ink-soft transition-colors hover:bg-ink/5"
                >
                  Dismiss
                </button>
                {spiceResult.permalink ? (
                  <a
                    href={spiceResult.permalink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto text-[11px] font-medium text-ink-soft underline decoration-dotted underline-offset-2 hover:text-caramel"
                  >
                    Book page
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}
          {spiceLookupError ? (
            <p className="mt-2 text-xs font-medium text-danger" role="alert">{spiceLookupError}</p>
          ) : null}
          </div>
        </fieldset>

        {/* tropes */}
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold tracking-wide text-ink-soft uppercase">Tropes</legend>
          <div className="flex flex-wrap gap-1.5">
            {TROPES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => toggleTrope(t)}
                aria-pressed={form.tropes.includes(t)}
                className={`rounded-full px-2.5 py-1.5 text-xs font-medium transition-all ${
                  form.tropes.includes(t) ? 'bg-caramel text-cream shadow-sm' : 'border border-line bg-surface text-ink-soft hover:bg-ink/5'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </fieldset>

        {/* content warnings */}
        <fieldset>
          <legend className="mb-1.5 text-xs font-semibold tracking-wide text-ink-soft uppercase">Content warnings</legend>
          <div className="flex flex-wrap gap-1.5">
            {CONTENT_WARNINGS.map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => toggleWarning(w)}
                aria-pressed={form.contentWarnings.includes(w)}
                className={`rounded-full px-2.5 py-1.5 text-xs font-medium transition-all ${
                  form.contentWarnings.includes(w) ? 'bg-plum text-cream shadow-sm' : 'border border-line bg-surface text-ink-soft hover:bg-ink/5'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </fieldset>

        {/* progress (if reading) */}
        {form.status === 'reading' && (
          <label className="text-xs">
            <span className="mb-1 flex justify-between font-semibold text-ink-soft">
              Progress <span className="text-caramel">{Math.round(form.progress * 100)}%</span>
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={form.progress}
              onChange={(e) => setField('progress', Number(e.target.value))}
              className="h-2 w-full cursor-pointer appearance-none rounded-full bg-ink/10 accent-caramel"
            />
          </label>
        )}

        {/* review & notes */}
        <label className="text-xs">
          <span className="mb-1 block font-semibold text-ink-soft">Review</span>
          <textarea
            value={form.review}
            onChange={(e) => setField('review', e.target.value)}
            rows={2}
            placeholder="What did you make of it?"
            className="w-full resize-y rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
          />
        </label>
        <label className="text-xs">
          <span className="mb-1 block font-semibold text-ink-soft">Notes</span>
          <textarea
            value={form.notes}
            onChange={(e) => setField('notes', e.target.value)}
            rows={2}
            placeholder="Marginalia, reminders…"
            className="w-full resize-y rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
          />
        </label>

        {/* shelf (new books) */}
        {!book && activeLocations.length > 0 && (
          <div className="rounded-2xl border border-line bg-surface p-3">
            <p className="mb-2 text-xs font-semibold text-ink-soft">Add a copy to a shelf (optional)</p>
            <label className="text-xs">
              <span className="mb-1 block font-semibold text-ink-soft">Shelf</span>
              <select
                value={shelfId}
                onChange={(e) => setShelfId(e.target.value)}
                className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
              >
                <option value="">Not on a shelf</option>
                {activeLocations.map((l) => (
                  <option key={l.id} value={l.id}>{l.name}</option>
                ))}
              </select>
            </label>
            {shelfId && (
              <label className="mt-2 block text-xs">
                <span className="mb-1 block font-semibold text-ink-soft">Condition</span>
                <select
                  value={copyCondition}
                  onChange={(e) => setCopyCondition(e.target.value as CopyCondition)}
                  className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
                >
                  <option value="mint">Mint</option>
                  <option value="good">Good</option>
                  <option value="fair">Fair</option>
                  <option value="poor">Poor</option>
                </select>
              </label>
            )}
          </div>
        )}

        {/* save error */}
        {saveError && (
          <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
            {saveError}
          </div>
        )}

        {/* actions */}
        <div className="sticky bottom-0 -mx-4 flex items-center gap-2 border-t border-line bg-surface/95 px-4 pt-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] backdrop-blur">
          {book ? (
            <button
              type="button"
              disabled={submitting}
              onClick={async () => {
                if (!window.confirm(effectiveOwnerId ? 'Delete this book from the shared library? Its physical copies go with it.' : 'Delete this book? It also removes its physical copies.')) return;
                setSubmitting(true);
                setSaveError(null);
                try {
                  if (effectiveOwnerId) {
                    const r = await shareDeleteBook(effectiveOwnerId, book.id);
                    if (!r.ok) { setSaveError(r.error ?? 'Could not delete the book.'); return; }
                  } else {
                    deleteBook(book.id);
                  }
                  onClose();
                } finally {
                  setSubmitting(false);
                }
              }}
              className="flex h-11 items-center gap-2 rounded-xl border border-danger/30 px-4 text-sm font-semibold text-danger transition-colors hover:bg-danger/10 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink-soft hover:bg-ink/5"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!canSave || submitting}
            className="h-11 flex-1 rounded-xl bg-mocha text-sm font-semibold tracking-wide text-cream shadow-card transition-all hover:bg-mocha-deep disabled:cursor-not-allowed disabled:opacity-40"
          >
            {submitting ? 'Saving…' : book ? 'Save changes' : 'Add to library'}
          </button>
        </div>
      </form>

      <ScanBarcodeSheet open={scanning} onClose={() => setScanning(false)} onDecoded={handleScanned} />
    </Sheet>
  );
}
