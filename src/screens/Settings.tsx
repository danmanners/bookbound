import { Settings as SettingsIcon } from 'lucide-react';
import EmptyState from '../components/EmptyState';

/** M2/M5 — export/import JSON, reset to demo data, app version. */
export default function Settings() {
  return (
    <div className="flex flex-col gap-4">
      <header className="px-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Settings</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Settings</h1>
      </header>
      <EmptyState
        icon={SettingsIcon}
        title="Export & reset"
        description="JSON export/import and reset-to-demo-data land in M2, polished in M5."
        hint="Milestone M2–M5"
      />
      <p className="px-1 text-xs text-ink-soft">Bookbound v0.1.0 — cozy by design, local-first.</p>
    </div>
  );
}
