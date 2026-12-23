import { useState } from 'react';
import { Send, Loader2, AtSign, Mail } from 'lucide-react';
import Sheet from './Sheet';
import { inviteToLibrary, type InviteMode } from '../lib/shared';
import { resolveLabel, SHARE_ROLES, SHARE_ROLE_LABEL, SHARE_ROLE_DESCRIPTION, type ShareRole } from '../lib/shares';
import type { Profile, ShareBy } from '../lib/model';

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  /** The signed-in user's email + uid — only for invites. */
  ownerEmail: string;
  ownerUid: string;
  /** The owner's profile — used to resolve the shared-by label. */
  ownerProfile: Profile | null;
  /** The owner's "shareBy" setting — what the owner presents in the share. */
  shareBy: ShareBy;
}

/**
 * The invite flow — the sheet is invite-only. Who the owner has shared with
 * — accepted shares and pending invites — is managed in the Settings screen.
 *
 * Two invite mechanisms: by email (default) or by handle. The label carried
 * on the share — "Shared by" — resolves per the owner's shareBy setting
 * (email / first name / full name / handle); for handle invites it defaults
 * to the owner's handle — the invite is addressed by handle, so the handle
 * is what the target sees.
 */
export default function ShareSheet({ open, onClose, ownerEmail, ownerUid, ownerProfile, shareBy }: ShareSheetProps) {
  const [mode, setMode] = useState<InviteMode>('email');
  const [email, setEmail] = useState('');
  const [handle, setHandle] = useState('');
  const [role, setRole] = useState<ShareRole>('patron');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const label = resolveLabel(mode === 'handle' ? 'handle' : shareBy, ownerProfile, ownerEmail);

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const target = mode === 'email' ? { mode: 'email' as const, email: email.trim() } : { mode: 'handle' as const, handle: handle.trim() };
    const result = await inviteToLibrary(ownerUid, ownerEmail, target, role, ownerProfile, mode === 'handle' ? 'handle' : shareBy);
    setBusy(false);
    if (result.ok) {
      setEmail('');
      setHandle('');
      setNotice(mode === 'email'
        ? 'Invitation sent — they’ll see it when they sign in.'
        : 'Invitation sent — they’ll see it when they sign in with that handle.');
    } else if (result.error) {
      setError(result.error);
    }
  };

  // No persistence — a stale pick is not allowed to survive a reopen.
  const maybeClose = () => {
    setEmail('');
    setHandle('');
    setNotice(null);
    setError(null);
    setMode('email');
    onClose();
  };

  return (
    <Sheet open={open} onClose={maybeClose} title="Share library" tall>
      <div className="flex flex-col gap-4 pb-6">
        <section className="rounded-2xl border border-line bg-raised p-4">
          <h3 className="font-display text-lg font-semibold text-ink">Invite someone in</h3>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            They must accept when they sign in — nothing is shared until they do.
          </p>

          {/* mechanism toggle */}
          <div className="mt-3 grid grid-cols-2 gap-2" role="group" aria-label="How to address the invite">
            <button
              type="button"
              onClick={() => setMode('email')}
              aria-pressed={mode === 'email'}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${mode === 'email' ? 'border-mocha bg-mocha text-cream' : 'border-line bg-surface text-ink hover:bg-ink/5'}`}
            >
              <Mail className="h-3.5 w-3.5" /> By email
            </button>
            <button
              type="button"
              onClick={() => setMode('handle')}
              aria-pressed={mode === 'handle'}
              className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition-colors ${mode === 'handle' ? 'border-mocha bg-mocha text-cream' : 'border-line bg-surface text-ink hover:bg-ink/5'}`}
            >
              <AtSign className="h-3.5 w-3.5" /> By handle
            </button>
          </div>

          {mode === 'email' ? (
            <label className="mt-3 block text-xs font-semibold text-ink-soft">
              Their email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="partner@example.com"
                autoComplete="email"
                className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-medium text-ink placeholder:text-ink-soft/60 focus:border-caramel"
              />
            </label>
          ) : (
            <label className="mt-3 block text-xs font-semibold text-ink-soft">
              Their handle
              <span className="mt-1 flex items-center gap-1.5">
                <span className="text-sm font-semibold text-ink-soft">@</span>
                <input
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ''))}
                  placeholder="partner"
                  autoComplete="off"
                  className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm font-medium text-ink placeholder:text-ink-soft/60 focus:border-caramel"
                />
              </span>
            </label>
          )}

          <fieldset className="mt-3">
            <legend className="text-xs font-semibold text-ink-soft">Access level</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {SHARE_ROLES.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r)}
                  aria-pressed={role === r}
                  className={`rounded-xl border p-3 text-left transition-colors ${role === r ? 'border-mocha bg-mocha text-cream' : 'border-line bg-surface text-ink hover:bg-ink/5'}`}
                >
                  <span className="block font-display text-sm font-semibold">{SHARE_ROLE_LABEL[r]}</span>
                  <span className={`mt-1 block text-[11px] leading-snug ${role === r ? 'text-cream/80' : 'text-ink-soft'}`}>
                    {SHARE_ROLE_DESCRIPTION[r]}
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          <p className="mt-3 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink-soft">
            You share as <span className="font-semibold text-ink">{label}</span>
            {mode === 'handle' ? ' — addressed to that @handle.' : '.'}
          </p>

          <button
            type="button"
            onClick={submit}
            disabled={busy || (mode === 'email' ? !email.trim() : !handle.trim())}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send invitation
          </button>
          {notice && <p className="mt-2 text-xs font-medium text-sage" role="status">{notice}</p>}
          {error && <p className="mt-2 text-xs font-medium text-danger" role="alert">{error}</p>}
        </section>

        <p className="text-center text-[11px] text-ink-soft">
          No emails or passwords are sent or shared — only the invitation and the role change once accepted.
        </p>
      </div>
    </Sheet>
  );
}
