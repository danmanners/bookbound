import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Sparkles, Loader2 } from 'lucide-react';

/**
 * Update prompt — when a new app version has been downloaded and is waiting,
 * show a small card offering to reload. Reload applies the new version — no
 * "close/re-open the app" needed. App Check / offline behavior is unchanged.
 *
 * Registered via the PWA plugin with registerType: 'prompt' — the plugin
 * auto-registers the SW, and `needRefresh` flips true only when a waiting
 * worker actually exists (never on a first-ever load). Clicking Refresh sends
 * SKIP_WAITING; the controlling event reloads the page into the new version.
 */
export default function UpdatePrompt() {
  const { needRefresh: [shouldPrompt, setShouldPrompt], updateServiceWorker } = useRegisterSW();
  const [busy, setBusy] = useState(false);

  if (!shouldPrompt) return null;

  const refresh = async () => {
    if (busy) return;
    setBusy(true);
    try {
      // The plugin reloads the page on the controlling event after SKIP_WAITING.
      await updateServiceWorker(true);
    } catch {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="App update available"
      className="fixed inset-x-4 bottom-24 z-50 mx-auto max-w-sm rounded-2xl border border-caramel/50 bg-raised p-4 shadow-card"
    >
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-caramel/15 text-caramel">
          <Sparkles className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink">A new version is available</p>
          <p className="text-xs text-ink-soft">Reload to get the latest Bookbound changes.</p>
        </div>
        <div className="flex shrink-0 flex-col gap-1.5">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={busy}
            className="flex h-9 items-center gap-1.5 rounded-xl bg-caramel px-3 text-xs font-semibold text-cream disabled:opacity-50"
          >
            {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShouldPrompt(false)}
            className="h-9 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-soft"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
