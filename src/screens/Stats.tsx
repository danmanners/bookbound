import { BarChart3 } from 'lucide-react';
import EmptyState from '../components/EmptyState';

/** M5 — reads-per-month, streaks, donut, histogram, spice distribution. */
export default function Stats() {
  return (
    <div className="flex flex-col gap-4">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Cross-cutting</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Stats</h1>
      </header>
      <EmptyState
        icon={BarChart3}
        title="Nothing to measure yet"
        description="Reading streaks, genre mix, and spice distribution land in M5."
        hint="Milestone M5 of the Bookbound spec"
      />
    </div>
  );
}
