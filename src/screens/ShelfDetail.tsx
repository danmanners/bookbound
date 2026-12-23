import { useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, ChevronLeft, MapPin, Plus, Pencil, Package, Trash2 } from 'lucide-react';
import { useBookbound } from '../store/store';
import type { Copy } from '../lib/model';
import { COPY_CONDITION_LABEL, COPY_STATUS_LABEL } from '../lib/model';
import Cover from '../components/Cover';
import EmptyState from '../components/EmptyState';
import Sheet from '../components/Sheet';
import AddCopySheet from '../components/AddCopySheet';

export default function ShelfDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const locations = useBookbound((s) => s.locations);
  const copies = useBookbound((s) => s.copies);
  const books = useBookbound((s) => s.books);
  const deleteLocation = useBookbound((s) => s.deleteLocation);
  const deleteCopy = useBookbound((s) => s.deleteCopy);
  const updateLocation = useBookbound((s) => s.updateLocation);

  const [addOpen, setAddOpen] = useState(searchParams.get('add') === '1');
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ name: '', room: '', capacity: '30' });
  const [formError, setFormError] = useState<string | null>(null);

  const loc = locations.find((l) => l.id === id);
  const bookById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const locCopies = useMemo(() => copies.filter((c) => c.locationId === id), [copies, id]);

  if (!loc) {
    return (
      <EmptyState
        icon={Package}
        title="Shelf not found"
        description="This shelf may have been deleted from somewhere else."
        action={
          <button type="button" onClick={() => navigate('/shelves')} className="mt-1 inline-flex h-11 items-center rounded-xl bg-mocha px-5 text-sm font-semibold text-cream">
            Back to shelves
          </button>
        }
      />
    );
  }

  const owned = locCopies.filter((c) => c.status === 'owned').length;
  const out = locCopies.filter((c) => c.status === 'checked-out').length;
  const lost = locCopies.filter((c) => c.status === 'lost').length;
  const used = owned + out;
  const capacity = Math.max(1, loc.capacity || 1);
  const pct = Math.min(1, used / capacity);

  const startEdit = () => {
    setForm({ name: loc.name, room: loc.room, capacity: String(loc.capacity) });
    setFormError(null);
    setEditing(true);
  };

  const saveEdit = () => {
    const name = form.name.trim();
    if (!name) {
      setFormError('Give the shelf a name.');
      return;
    }
    const capacity = Number(form.capacity);
    if (!Number.isFinite(capacity) || capacity < 0) {
      setFormError('Capacity must be a non-negative number.');
      return;
    }
    updateLocation(loc.id, { name, room: form.room.trim(), capacity });
    setEditing(false);
  };

  const confirmDeleteShelf = () => {
    if (window.confirm(`Delete "${loc.name}"? Its ${locCopies.length} ${locCopies.length === 1 ? 'copy' : 'copies'} will be removed too. This cannot be undone.`)) {
      deleteLocation(loc.id);
      navigate('/shelves');
    }
  };

  const confirmDeleteCopy = (c: Copy) => {
    const book = bookById.get(c.bookId);
    const label = book?.title ?? 'this copy';
    if (window.confirm(`Remove "${label}" from this shelf? The record (and its loan history) will be deleted. This cannot be undone.`)) {
      deleteCopy(c.id);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="px-1 pt-1">
        <button
          type="button"
          onClick={() => navigate('/shelves')}
          className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-soft hover:text-ink"
        >
          <ChevronLeft className="h-4 w-4" /> Shelves
        </button>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-ink">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-mocha/15 text-mocha">
                <MapPin className="h-4 w-4" />
              </span>
              <span className="truncate">{loc.name}</span>
            </h1>
            <p className="mt-0.5 text-xs text-ink-soft">{loc.room || 'No room set'}</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={startEdit}
              aria-label={`Edit ${loc.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink"
            >
              <Pencil className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={confirmDeleteShelf}
              aria-label={`Delete ${loc.name}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-danger/10 hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <section aria-label="Capacity" className="rounded-2xl border border-line bg-surface px-4 py-3">
        <div className="flex items-baseline justify-between text-xs text-ink-soft">
          <span className="font-semibold">{owned} of {loc.capacity} slots</span>
          <span className="text-ink-soft/80">{out} out · {lost} lost</span>
        </div>
        <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={owned} aria-valuemin={0} aria-valuemax={loc.capacity} aria-label={`${loc.name} capacity`}>
          <div className="h-full rounded-full bg-sage transition-all" style={{ width: `${pct * 100}%` }} />
        </div>
      </section>

      <button
        type="button"
        onClick={() => setAddOpen(true)}
        className="flex h-11 items-center justify-center gap-1.5 rounded-xl bg-mocha px-4 text-sm font-semibold text-cream shadow-card transition-transform hover:scale-[1.02]"
      >
        <Plus className="h-4 w-4" /> Add books
      </button>

      {locCopies.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Nothing here yet"
          description="Add books from your library — each book lives once, on one shelf."
          action={
            <button type="button" onClick={() => setAddOpen(true)} className="inline-flex h-11 items-center gap-2 rounded-xl bg-mocha px-5 text-sm font-semibold text-cream">
              <Plus className="h-4 w-4" /> Add books
            </button>
          }
        />
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface">
          {locCopies.map((c) => {
            const book = bookById.get(c.bookId);
            const statusColor = c.status === 'checked-out' ? 'bg-amber/15 text-amber-900' : c.status === 'lost' ? 'bg-danger/15 text-danger' : 'bg-sage/15 text-sage';
            return (
              <li key={c.id} className="flex items-center gap-3 px-3 py-2">
                <button
                  type="button"
                  onClick={() => navigate(`/library/${c.bookId}`)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  aria-label={`Open ${book?.title ?? 'book'}`}
                >
                  {book ? <Cover spec={book.cover} size={36} image={book.coverImage} /> : <span className="h-9 w-6" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{book?.title ?? 'Unknown book'}</p>
                    <p className="truncate text-xs text-ink-soft">{book?.author} · {COPY_CONDITION_LABEL[c.condition]}</p>
                  </div>
                </button>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusColor}`}>
                  {COPY_STATUS_LABEL[c.status]}
                </span>
                <button
                  type="button"
                  onClick={() => confirmDeleteCopy(c)}
                  aria-label={`Remove ${book?.title ?? 'this copy'} from this shelf`}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-danger/10 hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* add books sheet */}
      <AddCopySheet open={addOpen} onClose={() => setAddOpen(false)} shelfId={loc.id} shelfName={loc.name} />

      {/* edit shelf sheet */}
      <Sheet open={editing} onClose={() => setEditing(false)} title="Edit shelf">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveEdit();
          }}
          className="flex flex-col gap-3 pb-4"
        >
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Shelf name *</span>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm font-semibold text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Room</span>
            <input
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Capacity</span>
            <input
              value={form.capacity}
              onChange={(e) => setForm({ ...form, capacity: e.target.value.replace(/[^0-9]/g, '').slice(0, 4) })}
              inputMode="numeric"
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
            />
          </label>
          {formError && (
            <p role="alert" className="flex items-center gap-2 text-xs font-semibold text-danger">
              <AlertCircle className="h-3.5 w-3.5" /> {formError}
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setEditing(false)} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink-soft">
              Cancel
            </button>
            <button type="submit" className="h-11 flex-1 rounded-xl bg-mocha text-sm font-semibold text-cream">
              Save changes
            </button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}
