import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ChevronDown, ArrowUpDown, BookOpen, Users } from 'lucide-react';
import { useBookbound } from '../store/store';
import type { Book, BookStatus } from '../lib/model';
import { BOOK_STATUSES, BOOK_STATUS_LABEL } from '../lib/model';
import Cover from '../components/Cover';
import RatingStars from '../components/RatingStars';
import SpiceBadge from '../components/SpiceBadge';
import EmptyState from '../components/EmptyState';
import SwipeRow from '../components/SwipeRow';
import { useSharedLibraryBooks, type SharedBookRow } from '../lib/useSharedBooks';
import SharedBookModal from '../components/SharedBookModal';
import { SHARE_ROLE_LABEL } from '../lib/shares';

type SortKey = 'recent' | 'title' | 'rating' | 'author';

const STATUS_FILTERS: Array<BookStatus | 'all'> = ['all', ...BOOK_STATUSES];

const STATUS_DOT: Record<BookStatus, string> = {
  want: 'bg-sky',
  reading: 'bg-caramel',
  read: 'bg-sage',
  reread: 'bg-plum'
};

function isSharedRow(book: Book): boolean {
  return 'ownerId' in book && 'ownerLabel' in book;
}

export default function Library() {
  const books = useBookbound((s) => s.books);
  const sharedBooks = useSharedLibraryBooks();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookStatus | 'all'>('all');
  const [genre, setGenre] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('recent');
  const [sharedBook, setSharedBook] = useState<SharedBookRow | null>(null);

  const genres = useMemo(() => ['all', ...Array.from(new Set([...books, ...sharedBooks].map((b) => b.genre))).sort()], [books, sharedBooks]);

  const rows = useMemo(() => [...books, ...sharedBooks], [books, sharedBooks]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = rows.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (genre !== 'all' && b.genre !== genre) return false;
      if (q && !(b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q) || b.genre.toLowerCase().includes(q))) return false;
      return true;
    });
    const by: Record<SortKey, (a: Book, b: Book) => number> = {
      recent: (a, b) => b.createdAt.localeCompare(a.createdAt),
      title: (a, b) => a.title.localeCompare(b.title),
      rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
      author: (a, b) => a.author.localeCompare(b.author)
    };
    return [...filtered].sort(by[sort]);
  }, [rows, query, statusFilter, genre, sort]);

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1 pt-1">
        <h1 className="mt-1 flex items-baseline gap-2 font-display text-3xl font-semibold text-ink">
          Library
          <span className="text-base font-medium text-ink-soft">{visible.length}</span>
          {sharedBooks.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-caramel/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-caramel">
              <Users className="h-3 w-3" /> {sharedBooks.length} shared
            </span>
          )}
        </h1>
      </header>

      {/* search */}
      <label className="relative block">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search title, author, or genre…"
          aria-label="Search library"
          className="w-full rounded-2xl border border-line bg-raised py-3 pr-3 pl-10 text-sm text-ink placeholder:text-ink-soft/60 focus:border-caramel"
        />
      </label>

      {/* status chips */}
      <div role="group" aria-label="Filter by status" className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
        {STATUS_FILTERS.map((s) => {
          const active = statusFilter === s;
          const count = s === 'all' ? books.length : books.filter((b) => b.status === s).length;
          return (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              aria-pressed={active}
              className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-all ${
                active ? 'border-mocha bg-mocha text-cream shadow-sm' : 'border-line bg-surface text-ink-soft hover:bg-ink/5'
              }`}
            >
              {s === 'all' ? 'All' : BOOK_STATUS_LABEL[s]}
              <span className={active ? 'text-cream/80' : 'text-ink-soft/70'}>{count}</span>
            </button>
          );
        })}
      </div>

      {/* genre + sort */}
      <div className="flex items-center gap-2">
        <label className="relative flex-1">
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value)}
            aria-label="Filter by genre"
            className="w-full appearance-none rounded-xl border border-line bg-surface py-2.5 pr-8 pl-3 text-sm font-medium text-ink focus:border-caramel"
          >
            {genres.map((g) => (
              <option key={g} value={g}>{g === 'all' ? 'All genres' : g}</option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        </label>
        <label className="relative flex-1">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Sort by"
            className="w-full appearance-none rounded-xl border border-line bg-surface py-2.5 pr-8 pl-3 text-sm font-medium text-ink focus:border-caramel"
          >
            <option value="recent">Most recent</option>
            <option value="title">Title</option>
            <option value="author">Author</option>
            <option value="rating">Rating</option>
          </select>
          <ArrowUpDown className="pointer-events-none absolute top-1/2 right-2.5 h-4 w-4 -translate-y-1/2 text-ink-soft" />
        </label>
      </div>

      {/* list */}
      {visible.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Nothing matches"
          description={books.length === 0 ? 'Your shelf is empty — the + button adds your first book.' : 'No books match the current filters. Try clearing the search or status chip.'}
        />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {visible.map((b) => {
            const shared = isSharedRow(b);
            const sharedRow = shared ? (b as SharedBookRow) : null;
            const inner = (
              <>
                <Cover spec={b.cover} size={58} label={b.title} image={b.coverImage} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[b.status]}`} aria-hidden="true" />
                    <h2 className="truncate text-sm font-semibold text-ink">{b.title}</h2>
                  </div>
                  <p className="truncate text-xs text-ink-soft">{b.author} · {b.year}</p>
                  {sharedRow && (
                    <p className="mt-1 truncate text-[10px] font-semibold uppercase tracking-wide text-caramel">
                      Shared by {sharedRow.ownerLabel} · {SHARE_ROLE_LABEL[sharedRow.role]}
                    </p>
                  )}
                  <div className="mt-1.5 flex items-center gap-2">
                    <RatingStars value={b.rating} size={12} label="Rating" />
                    {b.spice != null && <SpiceBadge level={b.spice} size={11} />}
                    {b.status === 'reading' && !sharedRow && (
                      <span className="ml-auto text-[10px] font-semibold text-caramel">{Math.round(b.progress * 100)}%</span>
                    )}
                  </div>
                </div>
              </>
            );
            return (
              <li key={sharedRow ? `${sharedRow.ownerId}:${b.id}` : b.id}>
                {sharedRow ? (
                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => setSharedBook(sharedRow)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSharedBook(sharedRow);
                      }
                    }}
                    aria-label={`Open ${sharedRow.title} — in ${sharedRow.ownerLabel}'s library`}
                    className="group flex w-full cursor-pointer items-center gap-3 rounded-2xl border border-caramel/40 bg-caramel/5 p-2.5 text-left transition-all hover:scale-[1.01] hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-caramel/60"
                  >
                    {inner}
                  </div>
                ) : (
                  <SwipeRow book={b as Book}>
                    <Link
                      to={`/library/${b.id}`}
                      className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 transition-all hover:scale-[1.01] hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
                    >
                      {inner}
                    </Link>
                  </SwipeRow>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <SharedBookModal book={sharedBook} onClose={() => setSharedBook(null)} />
    </div>
  );
}
