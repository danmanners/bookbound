import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Plus, Trash2, MapPin, Pencil, X, AlertCircle, CircleCheck } from 'lucide-react';
import { useBookbound } from '../store/store';
import type { ShelfLocation } from '../lib/model';
import { COPY_STATUS_LABEL, COPY_CONDITION_LABEL } from '../lib/model';
import { isOverdue, isDueSoon } from '../lib/dates';
import Cover from '../components/Cover';
import EmptyState from '../components/EmptyState';
import Sheet from '../components/Sheet';
import AddCopySheet from '../components/AddCopySheet';

interface ShelfFormState {
  id: string | null;
  name: string;
  room: string;
  capacity: string;
}

const EMPTY_FORM: ShelfFormState = { id: null, name: '', room: '', capacity: '30' };

export default function Shelves() {
  const navigate = useNavigate();
  const locations = useBookbound((s) => s.locations);
  const copies = useBookbound((s) => s.copies);
  const books = useBookbound((s) => s.books);
  const addLocation = useBookbound((s) => s.addLocation);
  const updateLocation = useBookbound((s) => s.updateLocation);
  const deleteLocation = useBookbound((s) => s.deleteLocation);
  const deleteCopy = useBookbound((s) => s.deleteCopy);
  const returnCopy = useBookbound((s) => s.returnCopy);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<ShelfFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  // Which shelf the "+ Copy" sheet is open for (null = closed).
  const [copyShelf, setCopyShelf] = useState<{ id: string; name: string } | null>(null);

  const bookById = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const currentlyOut = useMemo(
    () => copies.filter((c) => c.status === 'checked-out'),
    [copies]
  );

  const overdue = currentlyOut.filter((c) => isOverdue(c.dueDate));
  const dueSoon = currentlyOut.filter((c) => !isOverdue(c.dueDate) && isDueSoon(c.dueDate));
  const plainOut = currentlyOut.filter((c) => !isDueSoon(c.dueDate));

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (l: ShelfLocation) => {
    setForm({ id: l.id, name: l.name, room: l.room, capacity: String(l.capacity) });
    setFormError(null);
    setFormOpen(true);
  };

  const saveForm = () => {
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
    if (form.id) {
      updateLocation(form.id, { name, room: form.room.trim(), capacity });
    } else {
      addLocation({ name, room: form.room.trim(), capacity });
    }
    setFormOpen(false);
  };

  const confirmDeleteCopy = (c: (typeof copies)[number]) => {
    const book = bookById.get(c.bookId);
    const label = book?.title ?? 'this copy';
    if (window.confirm(`Remove "${label}" from this shelf?\n\nThe record (and its loan history) will be deleted. This cannot be undone.`)) {
      deleteCopy(c.id);
    }
  };

  const confirmDelete = (l: ShelfLocation) => {
    const ownedCopies = copies.filter((c) => c.locationId === l.id);
    const message = ownedCopies.length > 0
      ? `Delete "${l.name}"? It will also remove the ${ownedCopies.length} cop${ownedCopies.length === 1 ? 'y' : 'ies'} stored there. This cannot be undone.`
      : `Delete "${l.name}"?`;
    if (window.confirm(message)) deleteLocation(l.id);
  };

  return (
    <div className="flex flex-col gap-5">
      <header className="flex items-center justify-between px-1 pt-1">
        <div>
          <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Shelves</h1>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="flex h-11 items-center gap-1.5 rounded-xl bg-mocha px-4 text-sm font-semibold text-cream shadow-card transition-transform hover:scale-[1.03]"
        >
          <Plus className="h-4 w-4" /> Shelf
        </button>
      </header>

      {/* currently out */}
      {currentlyOut.length > 0 && (
        <section aria-label="Currently out" className="flex flex-col gap-2">
          <h2 className="flex items-center gap-1.5 px-1 text-xs font-semibold uppercase tracking-wider text-ink-soft">
            <AlertCircle className="h-3.5 w-3.5 text-danger" /> Currently out ({currentlyOut.length})
          </h2>
          {[...overdue, ...dueSoon, ...plainOut].map((c) => {
            const book = bookById.get(c.bookId);
            const overdueFlag = isOverdue(c.dueDate);
            const dueSoonFlag = !overdueFlag && isDueSoon(c.dueDate);
            return (
              <li key={c.id} className="list-none">
                <div className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${overdueFlag ? 'border-danger/40 bg-danger/10' : dueSoonFlag ? 'border-amber/50 bg-amber/10' : 'border-line bg-surface'}`}>
                  {book ? <Cover spec={book.cover} size={40} image={book.coverImage} /> : <span className="h-10 w-10" />}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{book?.title ?? 'Unknown book'}</p>
                    <p className="text-xs text-ink-soft">
                      {c.borrower ?? '?'} · {locations.find((l) => l.id === c.locationId)?.name ?? 'Unknown shelf'}
                      {c.dueDate ? ` · due ${c.dueDate}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => returnCopy(c.id)}
                    className="flex h-9 shrink-0 items-center gap-1 rounded-lg bg-sage px-2.5 text-xs font-semibold text-cream"
                  >
                    <CircleCheck className="h-3.5 w-3.5" /> Return
                  </button>
                </div>
              </li>
            );
          })}
        </section>
      )}

      {/* shelves */}
      {locations.length === 0 ? (
        <EmptyState
          icon={Package}
          title="No shelves yet"
          description="Add a shelf to start tracking where your copies live — capacity, condition, and loans."
          action={
            <button type="button" onClick={openAdd} className="inline-flex h-11 items-center gap-2 rounded-xl bg-mocha px-5 text-sm font-semibold text-cream">
              <Plus className="h-4 w-4" /> Add a shelf
            </button>
          }
        />
      ) : (
        locations.map((loc) => {
          const locCopies = copies.filter((c) => c.locationId === loc.id);
          const owned = locCopies.filter((c) => c.status === 'owned').length;
          const out = locCopies.filter((c) => c.status === 'checked-out').length;
          const lost = locCopies.filter((c) => c.status === 'lost').length;
          const used = owned + out; // unique physical slots occupied
          const capacity = Math.max(1, loc.capacity || 1);
          const pct = Math.min(1, used / capacity);
          return (
            <section key={loc.id} className="overflow-hidden rounded-3xl border border-line bg-surface shadow-card" aria-label={loc.name}>
              <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
                <button
                  type="button"
                  onClick={() => navigate(`/shelves/${loc.id}`)}
                  className="flex min-w-0 items-center gap-2.5 text-left"
                  aria-label={`Open ${loc.name}`}
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-mocha/15 text-mocha">
                    <MapPin className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="truncate font-display text-base font-semibold text-ink underline-offset-2 hover:underline">{loc.name}</h2>
                    {loc.room && <p className="truncate text-[11px] text-ink-soft">{loc.room}</p>}
                  </div>
                </button>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setCopyShelf({ id: loc.id, name: loc.name })}
                    aria-label={`Add a copy to ${loc.name}`}
                    className="flex h-9 items-center gap-1 rounded-lg bg-mocha/10 px-2 text-xs font-semibold text-mocha hover:bg-mocha/20"
                  >
                    <Plus className="h-3.5 w-3.5" /> Copy
                  </button>
                  <button type="button" onClick={() => openEdit(loc)} aria-label={`Edit ${loc.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-ink/5 hover:text-ink">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button type="button" onClick={() => confirmDelete(loc)} aria-label={`Delete ${loc.name}`} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-danger/10 hover:text-danger">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="px-4 py-3">
                <div className="flex items-baseline justify-between text-xs text-ink-soft">
                  <span className="font-semibold">{owned} of {loc.capacity} slots</span>
                  <span className="text-ink-soft/80">{out} out · {lost} lost</span>
                </div>
                <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-ink/10" role="progressbar" aria-valuenow={owned} aria-valuemin={0} aria-valuemax={loc.capacity} aria-label={`${loc.name} capacity`}>
                  <div className="h-full rounded-full bg-sage transition-all" style={{ width: `${pct * 100}%` }} />
                </div>

                {locCopies.length === 0 ? (
                  <p className="mt-2 text-xs text-ink-soft">Empty shelf — use “+ Copy” to add one.</p>
                ) : (
                  <ul className="mt-2 flex flex-col divide-y divide-line">
                    {locCopies.map((c) => {
                      const book = bookById.get(c.bookId);
                      const statusColor = c.status === 'checked-out' ? 'bg-amber/15 text-amber-900' : c.status === 'lost' ? 'bg-danger/15 text-danger' : 'bg-sage/15 text-sage';
                      return (
                        <li key={c.id} className="flex items-center gap-3 py-2">
                          <button
                            type="button"
                            onClick={() => navigate(`/library/${c.bookId}`)}
                            className="flex min-w-0 flex-1 items-center gap-3 text-left"
                            aria-label={`Open ${book?.title ?? 'book'}`}
                          >
                            {book ? <Cover spec={book.cover} size={34} image={book.coverImage} /> : <span className="h-9 w-6" />}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-semibold text-ink">{book?.title ?? 'Unknown book'}</p>
                              <p className="truncate text-xs text-ink-soft">{COPY_CONDITION_LABEL[c.condition]}</p>
                            </div>
                          </button>
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${statusColor}`}>
                            {COPY_STATUS_LABEL[c.status]}
                          </span>
                          <button
                            type="button"
                            onClick={() => confirmDeleteCopy(c)}
                            aria-label={`Remove ${book?.title ?? 'this copy'} from ${loc.name}`}
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-soft hover:bg-danger/10 hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </section>
          );
        })
      )}

      {/* add/edit shelf sheet */}
      <Sheet open={formOpen} onClose={() => setFormOpen(false)} title={form.id ? 'Edit shelf' : 'New shelf'}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveForm();
          }}
          className="flex flex-col gap-4 pb-4"
        >
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Shelf name *</span>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Living Room Shelf"
              autoFocus
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-base font-semibold text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Room</span>
            <input
              value={form.room}
              onChange={(e) => setForm({ ...form, room: e.target.value })}
              placeholder="Living Room"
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
              <X className="h-3.5 w-3.5" /> {formError}
            </p>
          )}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setFormOpen(false)} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink-soft">
              Cancel
            </button>
            <button type="submit" className="h-11 flex-1 rounded-xl bg-mocha text-sm font-semibold text-cream">
              {form.id ? 'Save changes' : 'Add shelf'}
            </button>
          </div>
        </form>
      </Sheet>

      {copyShelf && (
        <AddCopySheet
          open={copyShelf !== null}
          onClose={() => setCopyShelf(null)}
          shelfId={copyShelf.id}
          shelfName={copyShelf.name}
        />
      )}
    </div>
  );
}
