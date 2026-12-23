import { Archive } from 'lucide-react';
import EmptyState from '../components/EmptyState';

/** M3 — locations + capacity bars + loan tracking. */
export default function Shelves() {
  return (
    <div className="flex flex-col gap-4">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Pillar C</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Shelves</h1>
      </header>
      <EmptyState
        icon={Archive}
        title="No shelves yet"
        description="Physical locations, copies, and loans land in M3."
        hint="Milestone M3 of the Bookbound spec"
      />
    </div>
  );
}
