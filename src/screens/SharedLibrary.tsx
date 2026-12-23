import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, MapPin, Loader2, Users, Check, RefreshCw, UserX, Plus, Pencil, LogOut } from 'lucide-react';
import { useBookbound } from '../store/store';
import Cover from '../components/Cover';
import RatingStars from '../components/RatingStars';
import EmptyState from '../components/EmptyState';
import BookFormSheet from '../components/BookFormSheet';
import { listenSharedLibrary, shareCheckout, shareReturn, leaveShare, type SharedSnapshot } from '../lib/shared';
import { SHARE_ROLE_LABEL, sharedByLabel } from '../lib/shares';
import type { Book, Copy } from '../lib/model';
import { useAuth } from '../lib/authContext';

/**
 * A shared library — read-only for patrons, plus checkout/return for
 * librarians. Data streams live from the owner's collections (rules gate
 * access); never cached locally.
 */
export default function SharedLibrary() {
  const { ownerId } = useParams<{ ownerId: string }>();
  const navigate = useNavigate();
  const memberships = useBookbound((s) => s.memberships);
  const shares = useBookbound((s) => s.invited);
  const membership = memberships.find((m) => m.ownerId === ownerId) ?? null;
  const acceptedShare = shares.find((s) => s.ownerId === ownerId && s.status === 'accepted') ?? null;

  const [snapshot, setSnapshot] = useState<SharedSnapshot>({ books: [], copies: [], loanEvents: [], locations: [] });
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'books' | 'shelves'>('books');
  const [query, setQuery] = useState('');
  const [busyCopyId, setBusyCopyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editBook, setEditBook] = useState<Book | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { user } = useAuth();

  // Render-time reset when navigating to a different library (no effect needed).
  const [loadedOwnerId, setLoadedOwnerId] = useState<string | null>(null);
  if (ownerId !== loadedOwnerId) {
    setLoadedOwnerId(ownerId ?? null);
    setStatus('loading');
    setError(null);
    setActionError(null);
    setSnapshot({ books: [], copies: [], loanEvents: [], locations: [] });
    setEditBook(null);
    setAddOpen(false);
  }

  useEffect(() => {
    if (!ownerId) return;
    let cancelled = false;
    let handle: { stop(): void } | undefined;
    (async () => {
      try {
        const h = await listenSharedLibrary(ownerId, (s) => {
          if (cancelled) return;
          setSnapshot(s);
          setStatus('ready');
        }, (msg) => {
          if (cancelled) return;
          setError(msg);
          setStatus('error');
        });
        if (cancelled) h.stop();
        else handle = h;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err));
          setStatus('error');
        }
      }
    })();
    return () => {
      cancelled = true;
      handle?.stop();
    };
  }, [ownerId]);

  const bookById = useMemo(() => new Map(snapshot.books.map((b) => [b.id, b])), [snapshot.books]);
  const copiesByLocation = useMemo(() => {
    const m = new Map<string, Copy[]>();
    for (const c of snapshot.copies) {
      const list = m.get(c.locationId) ?? [];
      list.push(c);
      m.set(c.locationId, list);
    }
    return m;
  }, [snapshot.copies]);

  const visibleBooks = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? snapshot.books.filter((b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q))
      : snapshot.books;
    return list.sort((a, b) => a.title.localeCompare(b.title));
  }, [snapshot.books, query]);

  const doCheckout = async (copy: Copy) => {
    const name = window.prompt('Who is borrowing this copy?');
    if (!name?.trim()) return;
    const due = window.prompt('Due date (YYYY-MM-DD, optional)');
    setBusyCopyId(copy.id);
    setActionError(null);
    const result = await shareCheckout(ownerId!, copy, name.trim(), due?.trim() || null, new Date().toISOString());
    setBusyCopyId(null);
    if (!result.ok) setActionError(result.error ?? 'Check-out failed.');
  };

  const doReturn = async (copy: Copy) => {
    setBusyCopyId(copy.id);
    setActionError(null);
    const result = await shareReturn(ownerId!, copy, new Date().toISOString());
    setBusyCopyId(null);
    if (!result.ok) setActionError(result.error ?? 'Return failed.');
  };

  const doLeave = async () => {
    if (!user || !acceptedShare || leaving) return;
    if (!window.confirm('Leave this shared library? You will lose access until someone invites you again.')) return;
    setLeaving(true);
    setActionError(null);
    const r = await leaveShare(acceptedShare, user.uid);
    setLeaving(false);
    if (r.ok) {
      navigate('/');
    } else {
      setActionError(r.error ?? 'Could not leave the shared library.');
    }
  };

  if (!membership) {
    return (
      <div className="flex flex-col gap-4">
        <header className="px-1 pt-1">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
            <ArrowLeft className="h-4 w-4" /> Home
          </Link>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ink">Shared library</h1>
        </header>
        <EmptyState
          icon={UserX}
          title="Not shared with you"
          description="You don’t have access to a library from this owner — it may have been revoked, or the link is wrong."
          action={
            <button type="button" onClick={() => navigate('/')} className="h-10 rounded-xl bg-mocha px-4 text-xs font-semibold text-cream">
              Back to home
            </button>
          }
        />
      </div>
    );
  }

  const ownerLabel = acceptedShare ? sharedByLabel(acceptedShare) : 'someone';
  const roleLabel = SHARE_ROLE_LABEL[membership.role];
  const isLibrarian = membership.role === 'librarian';

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1 pt-1">
        <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-soft hover:text-ink">
          <ArrowLeft className="h-4 w-4" /> Home
        </Link>
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-3xl font-semibold text-ink">Shared library</h1>
            <span className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${isLibrarian ? 'bg-mocha text-cream' : 'bg-caramel/15 text-caramel'}`}>
              {roleLabel}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void doLeave()}
            disabled={leaving}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-soft hover:bg-ink/5 disabled:opacity-50"
          >
            {leaving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogOut className="h-3.5 w-3.5" />} Leave
          </button>
        </div>
        <p className="mt-1 text-sm text-ink-soft">from {ownerLabel}</p>
      </header>

      {!isLibrarian && (
        <div className="rounded-2xl border border-caramel/40 bg-caramel/10 px-4 py-3 text-xs leading-relaxed text-ink">
          You have patron access — you can view this library but not check books out or edit it.
        </div>
      )}

      {status === 'error' && (
        <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">
          {error ?? 'Could not load the shared library.'}
        </div>
      )}

      {actionError && (
        <div role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{actionError}</div>
      )}

      {/* tabs */}
      <div className="flex gap-1.5" role="tablist" aria-label="Shared library views">
        {(['books', 'shelves'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            type="button"
            onClick={() => setTab(t)}
            className={`flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors ${tab === t ? 'bg-mocha text-cream' : 'bg-surface text-ink-soft border border-line'}`}
          >
            {t === 'books' ? <BookOpen className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />}
            {t === 'books' ? `Books (${snapshot.books.length})` : `Shelves (${snapshot.locations.length})`}
          </button>
        ))}
      </div>

      {status === 'loading' && (
        <div className="flex items-center justify-center gap-2 py-12 text-ink-soft">
          <Loader2 className="h-5 w-5 animate-spin" />
          <p className="text-sm">Loading the shared library…</p>
        </div>
      )}

      {tab === 'books' && (
        <div className="flex flex-col gap-3">
          {isLibrarian && (
            <button
              type="button"
              onClick={() => setAddOpen(true)}
              className="flex h-11 items-center justify-center gap-2 rounded-2xl bg-mocha text-sm font-semibold text-cream"
            >
              <Plus className="h-4 w-4" /> Add book
            </button>
          )}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by title or author…"
            className="h-11 w-full rounded-xl border border-line bg-surface px-4 text-sm text-ink placeholder:text-ink-soft focus:border-caramel"
          />
          {visibleBooks.length === 0 && status === 'ready' && (
            <EmptyState
              icon={BookOpen}
              title="Nothing to see"
              description={query ? 'No books match that search.' : 'This library is empty — nothing here yet.'}
            />
          )}
          <ul className="flex flex-col gap-2">
            {visibleBooks.map((b) => {
              const row = (
                <>
                  <Cover spec={b.cover} size={56} label={b.title} image={b.coverImage} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display text-base font-semibold text-ink">{b.title}</p>
                    <p className="truncate text-xs text-ink-soft">{b.author}</p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-soft">{b.status}</span>
                      {b.rating != null && <RatingStars value={b.rating} size={11} />}
                    </div>
                  </div>
                  {isLibrarian && (
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-line text-ink-soft" aria-hidden="true">
                      <Pencil className="h-3.5 w-3.5" />
                    </span>
                  )}
                </>
              );
              return (
                <li key={b.id}>
                  {isLibrarian ? (
                    <button
                      type="button"
                      onClick={() => setEditBook(b)}
                      aria-label={`Edit ${b.title}`}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition-transform hover:scale-[1.01]"
                    >
                      {row}
                    </button>
                  ) : (
                    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
                      {row}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === 'shelves' && (
        <div className="flex flex-col gap-3">
          {snapshot.locations.length === 0 && status === 'ready' && (
            <EmptyState icon={MapPin} title="No shelves yet" description="This library has no shelves — nothing physical to check out." />
          )}
          {snapshot.locations.map((loc) => {
            const copies = copiesByLocation.get(loc.id) ?? [];
            return (
              <section key={loc.id} className="rounded-2xl border border-line bg-surface p-3" aria-label={loc.name}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-semibold text-ink">{loc.name}</h2>
                    <p className="text-[11px] text-ink-soft">{loc.room || 'Unspecified room'} · {copies.length}/{loc.capacity || '∞'} copies</p>
                  </div>
                  <Users className="h-4 w-4 shrink-0 text-ink-soft" aria-hidden="true" />
                </div>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {copies.length === 0 && <li className="text-xs text-ink-soft">No copies here</li>}
                  {copies.map((c) => {
                    const book = bookById.get(c.bookId);
                    const isOut = c.status === 'checked-out';
                    return (
                      <li key={c.id} className="flex items-center gap-3 rounded-xl border border-line bg-raised p-2.5">
                        {book ? <Cover spec={book.cover} size={40} label={book.title} image={book.coverImage} /> : <span className="h-10 w-[28px] shrink-0 rounded bg-ink/5" />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-ink">{book?.title ?? 'Unknown book'}</p>
                          <p className="text-[11px] text-ink-soft">
                            {book?.author} · {c.condition}
                            {c.status === 'lost' && <span className="ml-1.5 font-semibold text-danger">Lost</span>}
                            {isOut && <span className="ml-1.5 font-semibold text-amber-700">Out — {c.borrower ?? 'unknown'}</span>}
                          </p>
                        </div>
                        {isLibrarian && c.status !== 'lost' && (
                          <button
                            type="button"
                            onClick={() => (isOut ? doReturn(c) : doCheckout(c))}
                            disabled={busyCopyId === c.id}
                            className={`flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold ${isOut ? 'bg-sage/15 text-sage' : 'bg-mocha text-cream'} disabled:opacity-50`}
                          >
                            {busyCopyId === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : isOut ? <Check className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                            {isOut ? 'Return' : 'Check out'}
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
      {isLibrarian && (
        <BookFormSheet
          key={editBook ? `edit-${editBook.id}` : addOpen ? 'new' : 'closed'}
          open={addOpen || Boolean(editBook)}
          onClose={() => { setAddOpen(false); setEditBook(null); }}
          book={editBook}
          remoteOwnerId={ownerId}
          remoteLocations={snapshot.locations}
        />
      )}
    </div>
  );
}
