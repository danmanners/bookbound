import { Flame } from 'lucide-react';
import EmptyState from '../components/EmptyState';

/** M4 — swipe deck + spice filter + pairing panel. */
export default function Discover() {
  return (
    <div className="flex flex-col gap-4">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Pillar B</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Discover</h1>
      </header>
      <EmptyState
        icon={Flame}
        title="The discovery deck is coming"
        description="Spice-flame ratings, trope tags, and pairing suggestions land in M4."
        hint="Milestone M4 of the Bookbound spec"
      />
    </div>
  );
}
