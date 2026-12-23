import { useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, MapPin, Plus, History, UserRound, AlertCircle, CheckCircle2 } from 'lucide-react';
import { useBookbound, useCopies, useLocations, useLoanEvents, useBook } from '../store/store';
import type { LoanEvent } from '../lib/model';
import { useUI } from '../store/ui';
import { COPY_STATUS_LABEL, COPY_CONDITION_LABEL, BOOK_STATUS_LABEL } from '../lib/model';
import { isOverdue, isDueSoon } from '../lib/dates';
import Cover from '../components/Cover';
import RatingStars from '../components/RatingStars';
import SpiceBadge from '../components/SpiceBadge';
import EmptyState from '../components/EmptyState';

function CopiesSection({ bookId }: { bookId: string }) {
  const copies = useCopies();
  const locations = useLocations();
  const loanEvents = useLoanEvents();
  const addCopy = useBookbound((s) => s.addCopy);
  const checkout = useBookbound((s) => s.checkout);
  const returnCopy = useBookbound((s) => s.returnCopy);
  const markLost = useBookbound((s) => s.markLost);
  const updateCopy = useBookbound((s) => s.updateCopy);

  const copiesForBook = useMemo(() => copies.filter((c) => c.bookId === bookId), [copies, bookId]);
  const [addingCopy, setAddingCopy] = useState(false);

  const locName = (id: string) => locations.find((l) => l.id === id)?.name ?? 'Unknown shelf';

  const eventsFor = (copyId: string): LoanEvent[] =>
    loanEvents.filter((e) => e.copyId === copyId).sort((a, b) => b.at.localeCompare(a.at));

  if (copiesForBook.length === 0 && !addingCopy) {
    return (
      <section className="rounded-3xl border border-dashed border-line-strong bg-surface/50 p-4">
        <h2 className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">Physical copies</h2>
        <p className="text-sm text-ink-soft">No physical copies recorded.</p>
        <button
          type="button"
          onClick={() => setAddingCopy(true)}
          className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-mocha px-4 text-sm font-semibold text-cream"
        >
          <Plus className="h-4 w-4" /> Add a copy
        </button>
      </section>
    );
  }

  return (
    <section aria-label="Physical copies" className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Physical copies</h2>
        <button
          type="button"
          onClick={() => setAddingCopy((v) => !v)}
          className="flex h-8 items-center gap-1 rounded-lg border border-line bg-surface px-2 text-xs font-semibold text-ink-soft hover:text-ink hover:border-caramel"
        >
          <Plus className="h-3.5 w-3.5" /> Add
        </button>
      </div>

      {addingCopy && locations.length > 0 && (
        <CopyForm
          locations={locations.map((l) => ({ id: l.id, name: l.name }))}
          onAdd={(input) => {
            addCopy(input);
            setAddingCopy(false);
          }}
          onCancel={() => setAddingCopy(false)}
          bookId={bookId}
        />
      )}

      {copiesForBook.map((c) => {
        const events = eventsFor(c.id);
        const overdue = isOverdue(c.dueDate);
        const dueSoon = isDueSoon(c.dueDate);
        return (
          <article key={c.id} className="rounded-2xl border border-line bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink/5 text-ink-soft">
                  <MapPin className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-ink">{locName(c.locationId)}</p>
                  <p className="text-xs text-ink-soft">
                    {COPY_CONDITION_LABEL[c.condition]} · {COPY_STATUS_LABEL[c.status]}
                  </p>
                </div>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${c.status === 'checked-out' ? (overdue ? 'bg-danger text-cream' : 'bg-amber text-ink') : c.status === 'lost' ? 'bg-danger/15 text-danger' : 'bg-sage/20 text-sage'}`}>
                {c.status === 'checked-out' ? (overdue ? 'Overdue' : dueSoon ? 'Due soon' : 'Out') : c.status === 'lost' ? 'Lost' : 'Owned'}
              </span>
            </div>

            {c.status === 'checked-out' && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-ink-soft">
                <UserRound className="h-3.5 w-3.5" />
                <span className="font-medium text-ink">{c.borrower ?? '?'}</span>
                {c.dueDate ? <span>· due {c.dueDate}</span> : null}
              </p>
            )}

            <div className="mt-2 flex flex-wrap gap-1.5">
              {c.status === 'owned' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const borrower = window.prompt('Borrower name?');
                      if (borrower) {
                        const due = window.prompt('Due date (YYYY-MM-DD) or leave blank?');
                        checkout(c.id, borrower, due?.trim() || null);
                      }
                    }}
                    className="h-9 rounded-lg bg-mocha px-3 text-xs font-semibold text-cream"
                  >
                    Check out
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Mark this copy lost?')) markLost(c.id);
                    }}
                    className="h-9 rounded-lg border border-danger/30 px-3 text-xs font-semibold text-danger hover:bg-danger/10"
                  >
                    Mark lost
                  </button>
                </>
              )}
              {c.status === 'checked-out' && (
                <button
                  type="button"
                  onClick={() => returnCopy(c.id)}
                  className="h-9 rounded-lg bg-sage px-3 text-xs font-semibold text-cream"
                >
                  Return
                </button>
              )}
              {c.status === 'lost' && (
                <button
                  type="button"
                  onClick={() => updateCopy(c.id, { status: 'owned', borrower: null, dueDate: null })}
                  className="h-9 rounded-lg border border-line px-3 text-xs font-semibold text-ink-soft hover:bg-ink/5"
                >
                  Mark restored
                </button>
              )}
            </div>

            {events.length > 0 && (
              <details className="mt-2 border-t border-line pt-2">
                <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-ink-soft">
                  <History className="h-3.5 w-3.5" /> History ({events.length})
                </summary>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {events.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-2 text-xs text-ink-soft">
                      <span className="flex items-center gap-1.5">
                        {e.kind === 'out' && <UserRound className="h-3 w-3" />}
                        {e.kind === 'return' && <CheckCircle2 className="h-3 w-3 text-sage" />}
                        {e.kind === 'lost' && <AlertCircle className="h-3 w-3 text-danger" />}
                        <span className="capitalize">{e.kind}</span>
                        {e.by && e.by !== 'you' ? <span className="text-ink-soft">· {e.by}</span> : null}
                        {e.note ? <span className="text-ink-soft/80">· {e.note}</span> : null}
                      </span>
                      <span className="shrink-0 text-ink-soft/80">{new Date(e.at).toLocaleDateString()}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </article>
        );
      })}
    </section>
  );
}

function CopyForm({
  locations,
  onAdd,
  onCancel,
  bookId
}: {
  locations: { id: string; name: string }[];
  onAdd: (input: { bookId: string; locationId: string; condition: 'mint' | 'good' | 'fair' | 'poor'; status: 'owned'; borrower: null; dueDate: null }) => void;
  onCancel: () => void;
  bookId: string;
}) {
  const [locationId, setLocationId] = useState(locations[0]?.id ?? '');
  const [condition, setCondition] = useState<'mint' | 'good' | 'fair' | 'poor'>('good');

  return (
    <form
      className="flex flex-col gap-2 rounded-2xl border border-line bg-raised/70 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!locationId) return;
        onAdd({ bookId, locationId, condition, status: 'owned', borrower: null, dueDate: null });
      }}
    >
      <label className="text-xs">
        <span className="mb-1 block font-semibold text-ink-soft">Shelf</span>
        <select
          value={locationId}
          onChange={(e) => setLocationId(e.target.value)}
          className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-sm text-ink focus:border-caramel"
        >
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
      </label>
      <label className="text-xs">
        <span className="mb-1 block font-semibold text-ink-soft">Condition</span>
        <select
          value={condition}
          onChange={(e) => setCondition(e.target.value as typeof condition)}
          className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-sm text-ink focus:border-caramel"
        >
          <option value="mint">Mint</option>
          <option value="good">Good</option>
          <option value="fair">Fair</option>
          <option value="poor">Poor</option>
        </select>
      </label>
      <div className="flex gap-2">
        <button type="submit" className="h-10 flex-1 rounded-xl bg-mocha text-sm font-semibold text-cream">Add copy</button>
        <button type="button" onClick={onCancel} className="h-10 rounded-xl border border-line px-4 text-sm font-semibold text-ink-soft">Cancel</button>
      </div>
    </form>
  );
}

export default function BookDetail() {
  const { id } = useParams();
  const book = useBook(id);
  const setRating = useBookbound((s) => s.setRating);
  const startReading = useBookbound((s) => s.startReading);
  const finishBook = useBookbound((s) => s.finishBook);
  const reopenBook = useBookbound((s) => s.reopenBook);
  const setProgress = useBookbound((s) => s.setProgress);
  const openAddBook = useUI((s) => s.openAddBook);

  if (!book) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Book not found"
        description="This book may have been deleted or reset to the demo library."
        action={<Link to="/library" className="mt-1 inline-flex h-11 items-center rounded-xl bg-mocha px-5 text-sm font-semibold text-cream">Back to library</Link>}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Link to="/library" className="inline-flex w-fit items-center gap-1.5 rounded-lg px-2 py-1 text-sm font-semibold text-caramel hover:bg-ink/5">
        <ArrowLeft className="h-4 w-4" /> Library
      </Link>

      <section className="flex items-start gap-4">
        {book.coverImage ? (
          <img
            src={book.coverImage}
            alt={book.title}
            className="h-32 w-[84px] shrink-0 rounded-xl border border-line object-cover shadow-card"
          />
        ) : (
          <Cover spec={book.cover} size={112} label={book.title} />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-caramel">{book.genre} · {book.year}</p>
          <h1 className="font-display text-2xl font-semibold leading-tight text-ink">{book.title}</h1>
          <p className="text-sm text-ink-soft">{book.author}</p>
          {book.spice != null && (
            <SpiceBadge level={book.spice} size={14} showLabel className="mt-1" />
          )}
          {book.pages > 0 && <p className="text-xs text-ink-soft">{book.pages} pages</p>}
        </div>
      </section>

      {/* status + progress */}
      <section className="rounded-2xl border border-line bg-surface p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">{BOOK_STATUS_LABEL[book.status]}</span>
          {book.status === 'reading' && (
            <span className="text-xs font-semibold text-caramel">{Math.round(book.progress * 100)}%</span>
          )}
        </div>
        {book.status === 'reading' ? (
          <input
            type="range" min={0} max={1} step={0.01} value={book.progress}
            onChange={(e) => setProgress(book.id, Number(e.target.value))}
            aria-label="Reading progress"
            className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-full bg-ink/10 accent-caramel"
          />
        ) : null}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {book.status === 'want' && (
            <button type="button" onClick={() => startReading(book.id)} className="h-9 rounded-lg bg-mocha px-3 text-xs font-semibold text-cream">Start reading</button>
          )}
          {book.status === 'reading' && (
            <button type="button" onClick={() => finishBook(book.id)} className="h-9 rounded-lg bg-sage px-3 text-xs font-semibold text-cream">Mark as read</button>
          )}
          {(book.status === 'read' || book.status === 'reread') && (
            <button type="button" onClick={() => reopenBook(book.id)} className="h-9 rounded-lg border border-line px-3 text-xs font-semibold text-ink-soft hover:bg-ink/5">Back to want-to-read</button>
          )}
        </div>
      </section>

      {/* rating + review */}
      <section className="rounded-2xl border border-line bg-surface p-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Rating</span>
          <RatingStars value={book.rating} onChange={(v) => setRating(book.id, v)} />
        </div>
        {book.review && (
          <blockquote className="mt-3 rounded-xl border border-line bg-raised/70 p-3 text-sm leading-relaxed text-ink italic">
            “{book.review}”
          </blockquote>
        )}
      </section>

      {/* tropes */}
      {book.tropes.length > 0 && (
        <section aria-label="Tropes" className="flex flex-wrap gap-1.5">
          {book.tropes.map((t) => (
            <span key={t} className="rounded-full bg-caramel/15 px-3 py-1.5 text-xs font-semibold text-caramel">{t}</span>
          ))}
        </section>
      )}

      {/* content warnings */}
      {book.contentWarnings.length > 0 && (
        <section aria-label="Content warnings" className="flex flex-wrap gap-1.5">
          {book.contentWarnings.map((w) => (
            <span key={w} className="rounded-full bg-plum/15 px-3 py-1.5 text-xs font-semibold text-plum">⚠ {w}</span>
          ))}
        </section>
      )}

      {book.isbn && (
        <p className="px-1 text-xs font-medium tracking-wide text-ink-soft">ISBN {book.isbn}</p>
      )}

      <CopiesSection bookId={book.id} />

      {/* edit / delete actions */}
      <button
        type="button"
        onClick={() => openAddBook(book)}
        className="h-12 rounded-2xl bg-mocha font-display text-base font-semibold text-cream shadow-card transition-transform hover:scale-[1.01]"
      >
        Edit book
      </button>
    </div>
  );
}
