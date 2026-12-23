import { useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { Sparkles } from 'lucide-react';

/** True only when this page is being controlled by an existing SW — the only
 * case where a waiting worker means an update is available for a real prior
 * version (never on a first-ever load). */
function hasExistingController(): boolean {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return false;
  return Boolean(navigator.serviceWorker.controller);
}

/**
 * Update prompt — when a new app version has been downloaded and is waiting,
 * show a small card offering to reload. Reload applies the new version — no
 * "close/re-open the app" needed. App Check / offline behavior is unchanged.
 *
 * Registered via the PWA plugin with registerType: 'prompt' — the plugin
 * auto-registers the SW and checks for updates on load and navigation; the
 * modal appears only once a waiting worker exists.
 */
export default function UpdatePrompt() {
  const { needRefresh, updateServiceWorker } = useRegisterSW();
  const [dismissed, setDismissed] = useState(false);
  const [controlled] = useState(() => hasExistingController());

  if (!needRefresh || !controlled || dismissed) return null;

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
            onClick={() => void updateServiceWorker(true)}
            className="h-9 rounded-xl bg-caramel px-3 text-xs font-semibold text-cream"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="h-9 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-soft"
          >
            Later
          </button>
        </div>
      </div>
    </div>
  );
}
