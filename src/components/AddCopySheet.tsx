import { useMemo, useState } from 'react';
import { Search, Check, MapPin } from 'lucide-react';
import { useBookbound } from '../store/store';
import Cover from './Cover';
import Sheet from './Sheet';
import type { CopyCondition } from '../lib/model';

interface AddCopySheetProps {
  open: boolean;
  onClose: () => void;
  /** Shelf the copy is being added to (required — coming from that shelf). */
  shelfId: string;
  shelfName: string;
}

/**
 * Book picker + condition form for adding a physical copy to a shelf without
 * leaving the Shelves screen — the shelf's "+ Copy" opens this.
 */
export default function AddCopySheet({ open, onClose, shelfId, shelfName }: AddCopySheetProps) {
  const books = useBookbound((s) => s.books);
  const copies = useBookbound((s) => s.copies);
  const locations = useBookbound((s) => s.locations);
  const addCopy = useBookbound((s) => s.addCopy);
  const updateCopy = useBookbound((s) => s.updateCopy);

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [condition, setCondition] = useState<CopyCondition>('good');

  // Reset every time the sheet opens so a stale pick doesn't survive on reopen.
  // (Render-time adjust pattern — no effect needed.)
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setQuery('');
      setSelectedId(null);
      setCondition('good');
    }
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? books.filter((b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q))
      : books;
    return list.slice(0, 12);
  }, [books, query]);

  const selected = books.find((b) => b.id === selectedId) ?? null;
  const selectedCopy = selected ? copies.find((c) => c.bookId === selected.id) ?? null : null;
  const selectedShelfName = selectedCopy ? locations.find((l) => l.id === selectedCopy.locationId)?.name ?? null : null;

  // One book lives once — adding a book that already lives elsewhere moves
  // it here (keeps the copy, changes the shelf). Never create a duplicate.
  const submit = () => {
    if (!selected) return;
    if (selectedCopy) {
      updateCopy(selectedCopy.id, { locationId: shelfId });
    } else {
      addCopy({
        bookId: selected.id,
        locationId: shelfId,
        condition,
        status: 'owned',
        borrower: null,
        dueDate: null
      });
    }
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Add a copy">
      <div className="flex max-h-[70dvh] flex-col gap-3 overflow-y-auto pb-4">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-ink-soft">→ {shelfName}</p>
        <label className="relative block">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your library…"
            autoFocus
            className="w-full rounded-xl border border-line bg-raised py-2.5 pl-9 pr-3 text-sm text-ink focus:border-caramel"
          />
        </label>

        {filtered.length === 0 ? (
          <p className="px-1 py-4 text-center text-sm text-ink-soft">
            {books.length === 0
              ? 'No books in your library yet — add a book first.'
              : 'No books match that search.'}
          </p>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line bg-surface">
            {filtered.map((b) => {
              const isSel = b.id === selectedId;
              const copy = copies.find((c) => c.bookId === b.id);
              const shelfName = copy ? locations.find((l) => l.id === copy.locationId)?.name ?? null : null;
              const onThis = copy?.locationId === shelfId;
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    disabled={onThis}
                    onClick={() => setSelectedId(isSel ? null : b.id)}
                    className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors ${onThis ? 'cursor-not-allowed opacity-50' : isSel ? 'bg-caramel/15' : 'hover:bg-ink/5'}`}
                  >
                    <Cover spec={b.cover} size={32} image={b.coverImage} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{b.title}</p>
                      <p className="truncate text-xs text-ink-soft">
                        {b.author}
                        {onThis ? ' · already on this shelf' : shelfName ? ` · on ${shelfName}` : ''}
                      </p>
                    </div>
                    {isSel && <Check className="h-4 w-4 shrink-0 text-caramel" />}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {selected && (
          <div className="flex flex-col gap-2 rounded-2xl border border-line bg-raised/70 p-3">
            {selectedCopy && (
              <p className="flex items-center gap-1.5 text-xs text-ink-soft">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-mocha" />
                Moved from <span className="font-semibold text-ink">{selectedShelfName ?? 'another shelf'}</span> — one book lives once.
              </p>
            )}
            {!selectedCopy && (
              <label className="text-xs">
                <span className="mb-1 block font-semibold text-ink-soft">Condition</span>
                <select
                  value={condition}
                  onChange={(e) => setCondition(e.target.value as CopyCondition)}
                  className="w-full rounded-xl border border-line bg-surface px-2.5 py-2 text-sm text-ink focus:border-caramel"
                >
                  <option value="mint">Mint</option>
                  <option value="good">Good</option>
                  <option value="fair">Fair</option>
                  <option value="poor">Poor</option>
                </select>
              </label>
            )}
            <div className="flex gap-2">
              <button type="button" onClick={submit} className="h-11 flex-1 rounded-xl bg-mocha text-sm font-semibold text-cream">
                {selectedCopy ? 'Move here' : 'Add copy'}
              </button>
              <button type="button" onClick={onClose} className="h-11 rounded-xl border border-line px-4 text-sm font-semibold text-ink-soft">
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}
