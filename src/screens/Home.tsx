import { Flame, BookOpen } from 'lucide-react';
import EmptyState from '../components/EmptyState';

/** M2 fills this in — progress bar, goals, recent additions, loan alerts. */
export default function Home() {
  const firstName = 'reader';
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">{greeting}</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">{firstName === 'reader' ? 'Hello, reader' : `Hello, ${firstName}`}</h1>
        <p className="mt-1 text-sm text-ink-soft">Your bookshop is warming up. M2 will fill this page with reading progress, goals, and loan alerts.</p>
      </header>
      <EmptyState
        icon={BookOpen}
        title="Nothing on the shelf yet"
        description="Your library, romance discovery, and physical shelves are coming together — M2 builds the Pillar A library."
        hint="Milestone M2 of the Bookbound spec"
      />
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface/70 px-4 py-3 text-sm text-ink-soft">
        <Flame className="h-5 w-5 text-flame" />
        <span>Spice counter preview — coming with Pillar B (M4).</span>
      </div>
    </div>
  );
}
