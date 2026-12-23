import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, ChevronDown, ArrowUpDown, BookOpen } from 'lucide-react';
import { useBookbound } from '../store/store';
import type { Book, BookStatus } from '../lib/model';
import { BOOK_STATUSES, BOOK_STATUS_LABEL } from '../lib/model';
import Cover from '../components/Cover';
import RatingStars from '../components/RatingStars';
import SpiceBadge from '../components/SpiceBadge';
import EmptyState from '../components/EmptyState';
import SwipeRow from '../components/SwipeRow';

type SortKey = 'recent' | 'title' | 'rating' | 'author';

const STATUS_FILTERS: Array<BookStatus | 'all'> = ['all', ...BOOK_STATUSES];

const STATUS_DOT: Record<BookStatus, string> = {
  want: 'bg-sky',
  reading: 'bg-caramel',
  read: 'bg-sage',
  reread: 'bg-plum'
};

export default function Library() {
  const books = useBookbound((s) => s.books);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<BookStatus | 'all'>('all');
  const [genre, setGenre] = useState<string>('all');
  const [sort, setSort] = useState<SortKey>('recent');

  const genres = useMemo(() => ['all', ...Array.from(new Set(books.map((b) => b.genre))).sort()], [books]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = books.filter((b) => {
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
  }, [books, query, statusFilter, genre, sort]);

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1 pt-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Pillar A</p>
        <h1 className="mt-1 flex items-baseline gap-2 font-display text-3xl font-semibold text-ink">
          Library
          <span className="text-base font-medium text-ink-soft">{visible.length}</span>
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
          {visible.map((b) => (
            <li key={b.id}>
              <SwipeRow book={b}>
              <Link
                to={`/library/${b.id}`}
                className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 transition-all hover:scale-[1.01] hover:shadow-card focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/40"
              >
                <Cover spec={b.cover} size={58} label={b.title} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${STATUS_DOT[b.status]}`} aria-hidden="true" />
                    <h2 className="truncate text-sm font-semibold text-ink">{b.title}</h2>
                  </div>
                  <p className="truncate text-xs text-ink-soft">{b.author} · {b.year}</p>
                  <div className="mt-1.5 flex items-center gap-2">
                    <RatingStars value={b.rating} size={12} label="Rating" />
                    {b.spice != null && <SpiceBadge level={b.spice} size={11} />}
                    {b.status === 'reading' && (
                      <span className="ml-auto text-[10px] font-semibold text-caramel">{Math.round(b.progress * 100)}%</span>
                    )}
                  </div>
                </div>
              </Link>
              </SwipeRow>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
