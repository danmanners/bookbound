import { Plus } from 'lucide-react';
import { useUI } from '../store/ui';
import BookFormSheet from './BookFormSheet';

/** FAB for Add Book — lives in the shell, opens the shared sheet. */
export default function AddBookFAB() {
  const sheetOpen = useUI((s) => s.sheetOpen);
  const editing = useUI((s) => s.editing);
  const closeSheet = useUI((s) => s.closeSheet);
  const openAddBook = useUI((s) => s.openAddBook);

  return (
    <>
      <button
        type="button"
        onClick={() => openAddBook()}
        aria-label="Add book"
        className="fixed right-4 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex h-14 w-14 items-center justify-center rounded-full bg-mocha text-cream shadow-card transition-transform hover:scale-105 active:scale-95 lg:right-6 lg:bottom-6"
      >
        <Plus className="h-7 w-7" strokeWidth={2.4} />
      </button>
      {/* Remount on every open — the form must start fresh from the book
          being edited (or empty for Add); without the key the last book's
          fields survive into the next "Add book". */}
      <BookFormSheet
        key={sheetOpen ? (editing ? `edit-${editing.id}` : 'new') : 'closed'}
        open={sheetOpen}
        onClose={closeSheet}
        book={editing}
      />
    </>
  );
}
