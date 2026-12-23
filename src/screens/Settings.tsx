import { useRef, useState } from 'react';
import { Download, Upload, RefreshCw, BookOpen, Settings as SettingsIcon, Info } from 'lucide-react';
import { useBookbound } from '../store/store';

export default function Settings() {
  const exportJSON = useBookbound((s) => s.exportJSON);
  const importJSON = useBookbound((s) => s.importJSON);
  const resetToDemo = useBookbound((s) => s.resetToDemo);
  const books = useBookbound((s) => s.books);
  const locations = useBookbound((s) => s.locations);
  const copies = useBookbound((s) => s.copies);
  const settings = useBookbound((s) => s.settings);
  const setGoalBooks = useBookbound((s) => s.setGoalBooksPerMonth);
  const setGoalPages = useBookbound((s) => s.setGoalPagesPerMonth);

  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [goalBooksInput, setGoalBooksInput] = useState(String(settings.goalBooksPerMonth));
  const [goalPagesInput, setGoalPagesInput] = useState(String(settings.goalPagesPerMonth));

  const show = (kind: 'ok' | 'err', text: string) => {
    setMessage({ kind, text });
    window.setTimeout(() => setMessage((m) => (m?.text === text ? null : m)), 6000);
  };

  const doExport = () => {
    const json = exportJSON();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bookbound-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    show('ok', 'Full backup downloaded — keep it somewhere safe. It never leaves your device.');
  };

  const doImport = async (file: File) => {
    try {
      const text = await file.text();
      const result = importJSON(text);
      if (result.ok) show('ok', 'Import complete — your library was replaced by the backup.');
      else show('err', `Import failed: ${result.error ?? 'unknown error'}`);
    } catch {
      show('err', 'Could not read the file.');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const doReset = () => {
    if (!window.confirm('Reset to demo data? This replaces your books, copies, and settings with the demo collection. Export first (above) if you want to keep anything.')) return;
    resetToDemo();
    show('ok', 'Reset to demo data.');
  };

  const saveGoals = () => {
    const b = Number(goalBooksInput);
    const p = Number(goalPagesInput);
    if (Number.isFinite(b) && b >= 0) setGoalBooks(b);
    if (Number.isFinite(p) && p >= 0) setGoalPages(p);
    show('ok', 'Goals saved.');
  };

  const totalCopies = copies.length;
  const owned = copies.filter((c) => c.status === 'owned').length;

  return (
    <div className="flex flex-col gap-4">
      <header className="px-1 pt-1">
        <p className="text-xs font-semibold tracking-[0.18em] text-caramel uppercase">Settings</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-ink">Settings</h1>
      </header>

      {message && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm font-medium ${message.kind === 'ok' ? 'border-sage/40 bg-sage/15 text-sage' : 'border-danger/40 bg-danger/10 text-danger'}`}
        >
          {message.text}
        </div>
      )}

      {/* About / stats line */}
      <section className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-mocha text-cream">
          <Info className="h-5 w-5" />
        </span>
        <div>
          <p className="font-display text-base font-semibold text-ink">Bookbound v0.1.0</p>
          <p className="text-xs text-ink-soft">
            {books.length} books · {totalCopies} copies ({owned} owned) · {locations.length} shelves
          </p>
        </div>
      </section>

      {/* Goals */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <BookOpen className="h-5 w-5 text-caramel" /> Monthly goals
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Books per month</span>
            <input
              type="number"
              min={0}
              max={24}
              value={goalBooksInput}
              onChange={(e) => setGoalBooksInput(e.target.value)}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-lg font-semibold text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Pages per month</span>
            <input
              type="number"
              min={0}
              max={10000}
              value={goalPagesInput}
              onChange={(e) => setGoalPagesInput(e.target.value)}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-lg font-semibold text-ink focus:border-caramel"
            />
          </label>
        </div>
        <button type="button" onClick={saveGoals} className="mt-3 h-11 w-full rounded-xl bg-mocha text-sm font-semibold text-cream">
          Save goals
        </button>
      </section>

      {/* Backup / restore */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <Download className="h-5 w-5 text-caramel" /> Backup & restore
        </h2>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={doExport} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream">
            <Download className="h-4 w-4" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex h-11 items-center justify-center gap-2 rounded-xl border border-line bg-surface text-sm font-semibold text-ink hover:bg-ink/5"
          >
            <Upload className="h-4 w-4" /> Import
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void doImport(file);
          }}
        />
        <p className="mt-2 text-xs text-ink-soft">
          Export downloads your entire collection as JSON. Import replaces it — keep a backup first. Nothing ever leaves your device.
        </p>
      </section>

      {/* Reset */}
      <section className="rounded-2xl border border-danger/30 bg-danger/5 p-4">
        <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-danger">
          <RefreshCw className="h-5 w-5" /> Reset to demo data
        </h2>
        <p className="text-sm text-ink-soft">Wipe your collection and start fresh with the seeded demo library.</p>
        <button type="button" onClick={doReset} className="mt-3 h-11 w-full rounded-xl border border-danger/40 bg-surface text-sm font-semibold text-danger hover:bg-danger/10">
          Reset to demo data
        </button>
      </section>

      <p className="px-1 pb-4 text-center text-xs text-ink-soft">
        <SettingsIcon className="mr-1 inline-block h-3.5 w-3.5 align-text-bottom" />
        Bookbound — cozy by design, local-first, zero secrets.
      </p>
    </div>
  );
}
