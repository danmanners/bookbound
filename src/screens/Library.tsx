import { LibraryBig } from 'lucide-react';
import EmptyState from '../components/EmptyState';

/** M2 — searchable library list with filters + sort. */
export default function Library() {
  return (
    <div className="flex flex-col gap-4">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Pillar A</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Library</h1>
      </header>
      <EmptyState
        icon={LibraryBig}
        title="Your shelf is empty"
        description="Add your first book — search, filters, and sorting land in M2."
        hint="Milestone M2 of the Bookbound spec"
      />
    </div>
  );
}
