import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Flame, AlertCircle, Clock, TrendingUp } from 'lucide-react';
import { useBookbound } from '../store/store';
import type { Book, Copy, ShelfLocation } from '../lib/model';
import { monthKey, isOverdue, isDueSoon } from '../lib/dates';
import Cover from '../components/Cover';
import SpiceBadge from '../components/SpiceBadge';
import EmptyState from '../components/EmptyState';
import SwipeRow from '../components/SwipeRow';
import SharedSection from '../components/SharedSection';

function progressOf(book: Book): number {
  if (book.status === 'read') return 1;
  if (book.status === 'reread') return 1;
  return Math.max(0, Math.min(1, book.progress));
}

function locationName(locations: ShelfLocation[], id: string): string {
  return locations.find((l) => l.id === id)?.name ?? 'Unknown shelf';
}

function loanAlerts(copies: Copy[], books: Book[], locations: ShelfLocation[]) {
  const bookById = new Map(books.map((b) => [b.id, b]));
  const out: Array<{ copy: Copy; book: Book; location: string; overdue: boolean; dueSoon: boolean }> = [];
  for (const c of copies) {
    if (c.status !== 'checked-out') continue;
    const book = bookById.get(c.bookId);
    if (!book) continue;
    out.push({
      copy: c,
      book,
      location: locationName(locations, c.locationId),
      overdue: isOverdue(c.dueDate),
      dueSoon: isDueSoon(c.dueDate)
    });
  }
  return out.sort((a, b) => (a.overdue === b.overdue ? 0 : a.overdue ? -1 : 1));
}

function GoalRing({ value, label }: { value: number; label: string }) {
  const pct = Math.max(0, Math.min(1, value));
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex items-center gap-3">
      <svg viewBox="0 0 80 80" className="h-16 w-16" role="img" aria-label={`${label}: ${Math.round(pct * 100)}%`}>
        <circle cx="40" cy="40" r={radius} fill="none" stroke="var(--color-line)" strokeWidth="8" />
        <circle
          cx="40" cy="40" r={radius} fill="none"
          stroke="var(--color-caramel)" strokeWidth="8" strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - pct)}
          transform="rotate(-90 40 40)"
          className="transition-all duration-700"
        />
        <text x="40" y="45" textAnchor="middle" fontSize="16" fontWeight="700" fill="var(--color-ink)" fontFamily="'Fraunces Variable', Georgia, serif">
          {Math.round(pct * 100)}%
        </text>
      </svg>
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">{label}</p>
        <p className="mt-0.5 text-sm font-medium text-ink">this month</p>
      </div>
    </div>
  );
}

export default function Home() {
  const books = useBookbound((s) => s.books);
  const copies = useBookbound((s) => s.copies);
  const locations = useBookbound((s) => s.locations);
  const settings = useBookbound((s) => s.settings);
  const setProgress = useBookbound((s) => s.setProgress);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const reading = useMemo(() => books.filter((b) => b.status === 'reading'), [books]);
  const current = reading[0] ?? null;

  const thisMonth = monthKey(new Date());
  const booksThisMonth = books.filter((b) => b.finishedAt && monthKey(b.finishedAt) === thisMonth).length;
  const goalBooks = Math.max(1, settings.goalBooksPerMonth);
  const booksGoal = booksThisMonth / goalBooks;

  const pagesThisMonth = books.reduce((sum, b) => {
    if (!b.finishedAt || monthKey(b.finishedAt) !== thisMonth) return sum;
    return sum + b.pages;
  }, 0);
  const goalPages = Math.max(1, settings.goalPagesPerMonth);
  const pagesGoal = pagesThisMonth / goalPages;

  const recent = useMemo(
    () => [...books].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3),
    [books]
  );

  const alerts = useMemo(() => loanAlerts(copies, books, locations), [copies, books, locations]);

  const spice = current?.spice ?? null;

  return (
    <div className="flex flex-col gap-5">
      <header className="px-1 pt-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">{greeting}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Good reads, reader</h1>
      </header>

      {/* shared libraries (invitations + co-managed collections) */}
      <SharedSection />

      {/* current reading card */}
      {current ? (
        <section className="overflow-hidden rounded-3xl border border-line bg-surface shadow-card" aria-label="Currently reading">
          <div className="flex gap-4 p-4">
            <Cover spec={current.cover} size={104} label={current.title} image={current.coverImage} />
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="text-xs font-semibold uppercase tracking-wider text-caramel">Reading now</p>
              <h2 className="mt-0.5 font-display text-lg font-semibold leading-tight text-ink">{current.title}</h2>
              <p className="mt-0.5 text-sm text-ink-soft">{current.author}</p>
              {spice != null && <SpiceBadge level={spice} size={14} className="mt-1" />}
              <div className="mt-auto pt-3">
                <div className="h-2 w-full overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={Math.round(progressOf(current) * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Reading progress">
                  <div className="h-full rounded-full bg-caramel transition-all" style={{ width: `${progressOf(current) * 100}%` }} />
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-ink-soft">
                  <span>{Math.round(progressOf(current) * 100)}% read</span>
                  <button
                    type="button"
                    onClick={() => setProgress(current.id, progressOf(current) + 0.02)}
                    className="h-8 rounded-lg bg-mocha px-2.5 text-xs font-semibold text-cream transition-transform hover:scale-105"
                  >
                    +10 pages
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <EmptyState
          icon={BookOpen}
          title="Nothing on your reading pile"
          description="Add a book and mark it reading to see it here, with a progress bar."
        />
      )}

      {/* goals */}
      <section className="grid grid-cols-2 gap-3" aria-label="Monthly goals">
        <div className="rounded-2xl border border-line bg-surface p-3">
          <GoalRing value={booksGoal} label="Books" />
        </div>
        <div className="rounded-2xl border border-line bg-surface p-3">
          <GoalRing value={pagesGoal} label="Pages" />
        </div>
      </section>

      {/* loan alerts */}
      {alerts.length > 0 && (
        <section aria-label="Loan alerts">
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-ink-soft">
            <span className="inline-flex items-center gap-1.5"><Clock className="h-3.5 w-3.5" /> Loans</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {alerts.map(({ copy, book, location, overdue, dueSoon }) => (
              <li key={copy.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${overdue ? 'border-danger/40 bg-danger/10' : 'border-line bg-surface'}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${overdue ? 'bg-danger/15 text-danger' : 'bg-amber/15 text-amber'}`}>
                  <AlertCircle className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{book.title}</p>
                  <p className="text-xs text-ink-soft">
                    {copy.borrower ?? '?'} · {location}
                    {copy.dueDate ? ` · due ${copy.dueDate}` : ''}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${overdue ? 'bg-danger text-cream' : 'bg-amber text-ink'}`}>
                  {overdue ? 'Overdue' : dueSoon ? 'Due soon' : 'Out'}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* recent additions */}
      <section aria-label="Recently added">
        <h2 className="mb-2 flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-ink-soft">
          <TrendingUp className="h-3.5 w-3.5" /> Recent additions
        </h2>
        <ul className="flex flex-col gap-2">
          {recent.map((b) => (
            <li key={b.id}>
              <SwipeRow book={b}>
              <Link
                to={`/library/${b.id}`}
                className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 transition-transform hover:scale-[1.01]"
              >
                <Cover spec={b.cover} size={44} image={b.coverImage} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{b.title}</p>
                  <p className="truncate text-xs text-ink-soft">{b.author}</p>
                </div>
                {b.spice != null && <SpiceBadge level={b.spice} size={12} />}
                <span className="shrink-0 rounded-md bg-ink/5 px-2 py-1 text-[10px] font-semibold tracking-wide text-ink-soft uppercase">
                  {b.status}
                </span>
              </Link>
              </SwipeRow>
            </li>
          ))}
          {recent.length === 0 && (
            <li className="text-sm text-ink-soft">No books yet — the + button opens the first one.</li>
          )}
        </ul>
      </section>

      {/* romance teaser */}
      <section aria-label="Romance teaser" className="rounded-2xl border border-line bg-gradient-to-br from-mocha/15 to-flame/10 p-4">
        <div className="flex items-center gap-2">
          <Flame className="h-5 w-5 text-flame" />
          <h2 className="font-display text-base font-semibold text-ink">Romance discovery</h2>
        </div>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
          Spice-flame ratings, trope tags, and pairings — coming with the Discover deck.
        </p>
        <Link to="/discover" className="mt-3 inline-flex h-10 items-center rounded-xl bg-mocha px-4 text-sm font-semibold text-cream shadow-card transition-transform hover:scale-105">
          Open Discover
        </Link>
      </section>
    </div>
  );
}
