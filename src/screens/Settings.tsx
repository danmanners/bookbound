import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, Upload, RefreshCw, BookOpen, Settings as SettingsIcon, Info, User, LogOut, LogIn, UserPlus, Trash2, Loader2, Share2, AtSign, UserX } from 'lucide-react';
import { useBookbound } from '../store/store';
import { useAuth } from '../lib/authContext';
import { useSyncStatus } from '../lib/syncState';
import Sheet from '../components/Sheet';
import { deleteAccount } from '../lib/deleteAccount';
import ShareSheet from '../components/ShareSheet';
import { resolveLabel } from '../lib/shares';
import type { ShareBy } from '../lib/model';
import { revokeShare } from '../lib/shared';
import { SHARE_ROLE_LABEL, targetDisplay } from '../lib/shares';

export default function Settings() {
  const exportJSON = useBookbound((s) => s.exportJSON);
  const importJSON = useBookbound((s) => s.importJSON);
  const resetToDemo = useBookbound((s) => s.resetToDemo);
  const clearLibrary = useBookbound((s) => s.clearLibrary);
  const books = useBookbound((s) => s.books);
  const locations = useBookbound((s) => s.locations);
  const copies = useBookbound((s) => s.copies);
  const settings = useBookbound((s) => s.settings);
  const setProfile = useBookbound((s) => s.setProfile);
  const setShareBy = useBookbound((s) => s.setShareBy);
  const setGoalBooks = useBookbound((s) => s.setGoalBooksPerMonth);
  const setGoalPages = useBookbound((s) => s.setGoalPagesPerMonth);

  const fileRef = useRef<HTMLInputElement>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const shares = useBookbound((s) => s.shares);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [goalBooksInput, setGoalBooksInput] = useState(String(settings.goalBooksPerMonth));
  const [goalPagesInput, setGoalPagesInput] = useState(String(settings.goalPagesPerMonth));
  const [firstNameInput, setFirstNameInput] = useState(settings.profile?.firstName ?? '');
  const [lastNameInput, setLastNameInput] = useState(settings.profile?.lastName ?? '');
  const [handleInput, setHandleInput] = useState(settings.profile?.handle ?? '');
  const [shareByInput, setShareByInput] = useState<ShareBy>(settings.shareBy ?? 'fullName');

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

  const doClear = () => {
    if (!window.confirm('Clear your library? This deletes your books, copies, loans, and shelves — locally and in your cloud account. Export first (above) if you want a backup.')) return;
    clearLibrary();
    show('ok', 'Library cleared.');
  };

  const revoke = async (share: (typeof shares)[number]) => {
    if (revoking) return;
    const key = shareKey(share);
    setRevoking(key);
    setRevokeError(null);
    const result = await revokeShare(share);
    if (!result.ok && result.error) setRevokeError(result.error);
    setRevoking(null);
  };

  // The inline lists key each row by the target's display identity.
  const shareKey = (share: (typeof shares)[number]) => targetDisplay(share);

  const saveProfile = () => {
    setProfile({ firstName: firstNameInput, lastName: lastNameInput, handle: handleInput });
    setShareBy(shareByInput);
    show('ok', 'Profile saved — this is what librarians will see as "Shared by".');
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
  const acceptedShares = shares.filter((s) => s.status === 'accepted');
  const pendingShares = shares.filter((s) => s.status === 'pending');

  const { user, loading: authLoading, configured, signOut } = useAuth();

  const previewLabel = resolveLabel(shareByInput, { firstName: firstNameInput, lastName: lastNameInput, handle: handleInput }, user?.email ?? 'you');
  const syncPhase = useSyncStatus((s) => s.phase);

  // danger zone — delete account
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const doDeleteAccount = async () => {
    if (!user || deleting) return;
    if (deleteEmail.trim().toLowerCase() !== (user.email ?? '').toLowerCase()) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteAccount(user.uid, () => {});
      if (result.ok) {
        setDeleteOpen(false);
        resetToDemo();
        show('ok', 'Your account and everything in it has been deleted.');
      } else {
        setDeleteError(result.error ?? 'Deletion failed.');
      }
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };
  const syncMessage = useSyncStatus((s) => s.message);

  const syncLabel =
    syncPhase === 'synced' ? 'Synced'
    : syncPhase === 'connecting' ? 'Syncing…'
    : syncPhase === 'error' ? 'Sync error'
    : syncPhase === 'local' ? 'Local only'
    : 'Not configured';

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

      {/* Account & sync */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <User className="h-5 w-5 text-caramel" /> Account
        </h2>
        {!configured ? (
          <p className="text-sm text-ink-soft">
            Sign-in is not available — Firebase is not configured for this build. Your library stays
            fully local on this device. Set the <code className="rounded bg-cream px-1 py-0.5 text-xs">VITE_FIREBASE_*</code> env
            vars (see <code className="rounded bg-cream px-1 py-0.5 text-xs">.env.example</code>) to enable accounts and sync.
          </p>
        ) : authLoading ? (
          <p className="text-sm text-ink-soft">Checking your account…</p>
        ) : user ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{user.email ?? user.uid}</p>
                <p className="mt-0.5 text-xs text-ink-soft">
                  Sync:{' '}
                  <span className={syncPhase === 'error' ? 'text-danger' : 'text-sage'}>{syncLabel}</span>
                </p>
                {syncPhase === 'error' && syncMessage && (
                  <p className="mt-1 text-xs text-danger">{syncMessage}</p>
                )}
                {syncPhase === 'synced' && (
                  <p className="mt-1 text-xs text-ink-soft">Your library is synced to Firestore.</p>
                )}
              </div>
              <button
                type="button"
                onClick={signOut}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink hover:bg-ink/5"
              >
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-ink-soft">
              Sign in to sync your library across devices. Without an account, your library stays on this device.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link
                to="/auth"
                className="flex h-11 items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream"
              >
                <LogIn className="h-4 w-4" /> Sign in
              </Link>
              <Link
                to="/auth?mode=create"
                className="flex h-11 items-center justify-center gap-2 rounded-xl border border-caramel/50 bg-caramel/10 text-sm font-semibold text-caramel"
              >
                <UserPlus className="h-4 w-4" /> Create account
              </Link>
            </div>
          </div>
        )}
      </section>


      {/* Sharing */}
      <section className="rounded-2xl border border-line bg-surface p-4" aria-label="Sharing">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
            <Share2 className="h-5 w-5 text-caramel" /> Share your library
          </h2>
          {user ? (
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-mocha px-3 text-xs font-semibold text-cream"
            >
              <UserPlus className="h-3.5 w-3.5" /> Invite
            </button>
          ) : null}
        </div>
        {user ? (
          <>
            <p className="mt-2 text-xs leading-relaxed text-ink-soft">
              People with access to your library — invitations live inside Bookbound; nothing is shared until they accept.
            </p>
            {revokeError ? (
              <p className="mt-2 text-xs font-medium text-danger" role="alert">{revokeError}</p>
            ) : null}

            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
              With access{acceptedShares.length > 0 ? ` (${acceptedShares.length})` : ''}
            </p>
            {acceptedShares.length === 0 ? (
              <p className="mt-1.5 text-sm text-ink-soft">Nobody yet — tap Invite to share your library.</p>
            ) : (
              <ul className="mt-1.5 flex flex-col gap-2">
                {acceptedShares.map((s) => (
                  <li key={shareKey(s)} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{s.targetEmail}</p>
                      <p className="text-[11px] text-ink-soft">{SHARE_ROLE_LABEL[s.role]} — access granted</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void revoke(s)}
                      disabled={revoking === shareKey(s)}
                      className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-danger/10 px-2.5 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50"
                    >
                      {revoking === shareKey(s) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserX className="h-3.5 w-3.5" />}
                      Revoke
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-soft">
              Pending{pendingShares.length > 0 ? ` (${pendingShares.length})` : ''}
            </p>
            {pendingShares.length === 0 ? (
              <p className="mt-1.5 text-sm text-ink-soft">No pending invitations.</p>
            ) : (
              <ul className="mt-1.5 flex flex-col gap-2">
                {pendingShares.map((s) => (
                  <li key={shareKey(s)} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-raised px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{targetDisplay(s)}</p>
                      <p className="text-[11px] text-ink-soft">Invited as {SHARE_ROLE_LABEL[s.role]} — waiting for them to accept</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void revoke(s)}
                      disabled={revoking === shareKey(s)}
                      className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink-soft hover:bg-ink/5 disabled:opacity-50"
                    >
                      {revoking === shareKey(s) ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserX className="h-3.5 w-3.5" />}
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">
            Sign in to share your library with a partner — invitations live inside Bookbound and the other person must accept before anything is shared.
          </p>
        )}
      </section>

      {/* About / stats line */}
      <section className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-mocha text-cream">
          <Info className="h-5 w-5" />
        </span>
        <div>
          <p className="font-display text-base font-semibold text-ink">Bookbound v{__APP_VERSION__}</p>
          <p className="text-xs text-ink-soft">
            {books.length} books · {totalCopies} copies ({owned} owned) · {locations.length} shelves
          </p>
        </div>
      </section>

      {/* Name & handle */}
      <section className="rounded-2xl border border-line bg-surface p-4">
        <h2 className="mb-1 flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <AtSign className="h-5 w-5 text-caramel" /> Name &amp; handle
        </h2>
        <p className="mb-3 text-xs leading-relaxed text-ink-soft">
          Optional — shown as "Shared by" when you invite someone into your library.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">First name</span>
            <input
              value={firstNameInput}
              onChange={(e) => setFirstNameInput(e.target.value)}
              placeholder="Dan"
              maxLength={60}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
            />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-semibold text-ink-soft">Last name</span>
            <input
              value={lastNameInput}
              onChange={(e) => setLastNameInput(e.target.value)}
              placeholder="Manners"
              maxLength={60}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
            />
          </label>
        </div>
        <label className="mt-2 block text-xs">
          <span className="mb-1 block font-semibold text-ink-soft">Handle</span>
          <span className="flex items-center gap-1.5">
            <span className="text-sm font-semibold text-ink-soft">@</span>
            <input
              value={handleInput}
              onChange={(e) => setHandleInput(e.target.value)}
              placeholder="danmanners"
              maxLength={30}
              pattern="[a-z0-9_-]+"
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-caramel"
            />
          </span>
        </label>
        <fieldset className="mt-3">
          <legend className="text-xs font-semibold text-ink-soft">Shared by</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5" role="radiogroup" aria-label="What you share as">
            {([
              { id: 'email', label: 'Email' },
              { id: 'firstName', label: 'First name' },
              { id: 'fullName', label: 'Full name' },
              { id: 'handle', label: 'Handle' }
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={shareByInput === opt.id}
                onClick={() => setShareByInput(opt.id)}
                className={`h-10 rounded-xl border text-xs font-semibold transition-colors ${shareByInput === opt.id ? 'border-mocha bg-mocha text-cream' : 'border-line bg-surface text-ink hover:bg-ink/5'}`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-soft">
            You share as <span className="font-semibold text-ink">{previewLabel}</span> — this is what appears as "Shared by" when you invite someone.
          </p>
        </fieldset>
        <button type="button" onClick={saveProfile} className="mt-3 h-11 w-full rounded-xl bg-mocha text-sm font-semibold text-cream">
          Save profile
        </button>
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

      {/* Reset / clear — demo data is guest-only; signed-in users clear instead */}
      <section className="rounded-2xl border border-danger/30 bg-danger/5 p-4">
        {user ? (
          <>
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-danger">
              <RefreshCw className="h-5 w-5" /> Clear my library
            </h2>
            <p className="text-sm text-ink-soft">
              Delete every book, copy, loan, and shelf from this device and your cloud — settings are kept.
              Demo data is never seeded into your account. Export first (above) if you want a backup.
            </p>
            <button type="button" onClick={doClear} className="mt-3 h-11 w-full rounded-xl border border-danger/40 bg-surface text-sm font-semibold text-danger hover:bg-danger/10">
              Clear my library
            </button>
          </>
        ) : (
          <>
            <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-danger">
              <RefreshCw className="h-5 w-5" /> Reset to demo data
            </h2>
            <p className="text-sm text-ink-soft">Wipe your collection and start fresh with the seeded demo library.</p>
            <button type="button" onClick={doReset} className="mt-3 h-11 w-full rounded-xl border border-danger/40 bg-surface text-sm font-semibold text-danger hover:bg-danger/10">
              Reset to demo data
            </button>
          </>
        )}
      </section>

      {/* danger zone — delete the account (signed-in users only) */}
      {user ? (
        <section className="rounded-2xl border border-danger/30 bg-danger/5 p-4">
          <h2 className="mb-2 flex items-center gap-2 font-display text-lg font-semibold text-danger">
            <Trash2 className="h-5 w-5" /> Delete my account
          </h2>
          <p className="text-sm text-ink-soft">
            Permanently deletes your account and every book, copy, loan, and shelf in it —
            on this device and in your cloud account. This cannot be undone.
          </p>
          <button
            type="button"
            onClick={() => { setDeleteEmail(''); setDeleteError(null); setDeleteOpen(true); }}
            className="mt-3 h-11 w-full rounded-xl bg-danger text-sm font-semibold text-cream hover:opacity-90"
          >
            Delete my account
          </button>
        </section>
      ) : null}

      {user ? (
        <ShareSheet
          open={shareOpen}
          onClose={() => setShareOpen(false)}
          ownerEmail={user.email ?? ''}
          ownerUid={user.uid}
          ownerProfile={settings.profile ?? null}
          shareBy={settings.shareBy ?? 'fullName'}
        />
      ) : null}

      <p className="px-1 pb-4 text-center text-xs text-ink-soft">
        <SettingsIcon className="mr-1 inline-block h-3.5 w-3.5 align-text-bottom" />
        Bookbound — cozy by design, local-first, zero secrets.
      </p>

      {/* delete-account confirm */}
      <Sheet open={deleteOpen} onClose={() => !deleting && setDeleteOpen(false)} title="Delete my account" tall={false}>
        <div className="flex flex-col gap-4 px-4 pb-6">
          <p className="text-sm text-ink-soft">
            All of your books, copies, loans, shelves, and settings will be permanently deleted
            from this device and your cloud account. The account itself will be removed.
          </p>
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink-soft">
              Type your email to confirm — <span className="font-semibold text-ink">{user?.email}</span>
            </label>
            <input
              type="email"
              value={deleteEmail}
              onChange={(e) => setDeleteEmail(e.target.value)}
              placeholder={user?.email ?? ''}
              disabled={deleting}
              className="w-full rounded-xl border border-line bg-raised px-3 py-2.5 text-sm text-ink focus:border-danger"
              autoComplete="email"
            />
          </div>
          {deleteError ? (
            <p className="text-xs font-medium text-danger">{deleteError}</p>
          ) : null}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setDeleteOpen(false)}
              disabled={deleting}
              className="h-11 flex-1 rounded-xl border border-line bg-surface text-sm font-semibold text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void doDeleteAccount()}
              disabled={deleting || deleteEmail.trim().toLowerCase() !== (user?.email ?? '').toLowerCase()}
              className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-danger text-sm font-semibold text-cream disabled:opacity-50"
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {deleting ? 'Deleting…' : 'Delete permanently'}
            </button>
          </div>
        </div>
      </Sheet>
    </div>
  );
}
