import { Plus } from 'lucide-react';
import { useUI } from '../store/ui';
import { useBookbound } from '../store/store';
import { sharedByLabel } from '../lib/shares';
import BookFormSheet from './BookFormSheet';

/** FAB for Add Book — lives in the shell, opens the shared sheet. When the
 * user has Librarian access to a shared library, the new-book form lets
 * them pick which library to add to. */
export default function AddBookFAB() {
  const sheetOpen = useUI((s) => s.sheetOpen);
  const editing = useUI((s) => s.editing);
  const closeSheet = useUI((s) => s.closeSheet);
  const openAddBook = useUI((s) => s.openAddBook);
  const memberships = useBookbound((s) => s.memberships);
  const invited = useBookbound((s) => s.invited);

  // Librarian-shared libraries — eligible "add to" targets for a new book.
  const sharedTargets = memberships
    .filter((m) => m.role === 'librarian')
    .map((m) => {
      const acceptedShare = invited.find((s) => s.ownerId === m.ownerId && s.status === 'accepted');
      return acceptedShare ? { ownerId: m.ownerId, label: sharedByLabel(acceptedShare) } : null;
    })
    .filter((t): t is { ownerId: string; label: string } => t !== null);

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
        addTargets={editing === null && sharedTargets.length > 0 ? sharedTargets : undefined}
      />
    </>
  );
}
