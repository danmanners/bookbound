import { useState } from 'react';
import { Send, UserPlus, UserX, Check, Loader2 } from 'lucide-react';
import Sheet from './Sheet';
import { useBookbound } from '../store/store';
import { inviteToLibrary, revokeShare } from '../lib/shared';
import { SHARE_ROLES, SHARE_ROLE_LABEL, SHARE_ROLE_DESCRIPTION, type ShareRole } from '../lib/shares';
import type { Profile } from '../lib/model';

interface ShareSheetProps {
  open: boolean;
  onClose: () => void;
  /** The signed-in user's email + uid — only for invites. */
  ownerEmail: string;
  ownerUid: string;
  /** The owner's profile — carried on the invite so the target sees "Shared by". */
  ownerProfile: Profile | null;
}

/**
 * Share your library with another person.
 *
 * The invitation lives inside Bookbound — no email is sent; the other
 * person sees it when they sign in and accepts in the app. Librarian =
 * they can view AND manage the shared library (checkout/return); Patron =
 * read-only. Revocation is per-invite — the rules cut access at the next
 * read, no extra cleanup needed.
 */
export default function ShareSheet({ open, onClose, ownerEmail, ownerUid, ownerProfile }: ShareSheetProps) {
  const shares = useBookbound((s) => s.shares);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<ShareRole>('patron');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<string | null>(null);

  const pending = shares.filter((s) => s.status === 'pending');
  const accepted = shares.filter((s) => s.status === 'accepted');

  const submit = async () => {
    if (!email.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const result = await inviteToLibrary(ownerUid, ownerEmail, email.trim(), role, ownerProfile ?? undefined);
    setBusy(false);
    if (result.ok) {
      setEmail('');
      setNotice('Invitation sent — they’ll see it when they sign in.');
    } else if (result.error) {
      setError(result.error);
    }
  };

  const revoke = async (targetEmail: string) => {
    if (revoking || busy) return;
    setRevoking(targetEmail);
    setError(null);
    const share = shares.find((s) => s.targetEmail === targetEmail);
    if (share) {
      const result = await revokeShare(share);
      if (!result.ok && result.error) setError(result.error);
    }
    setRevoking(null);
  };

  // No persistence — a stale pick is not allowed to survive a reopen.
  const maybeClose = () => {
    setEmail('');
    setNotice(null);
    setError(null);
    onClose();
  };

  return (
    <Sheet open={open} onClose={maybeClose} title="Share library" tall>
      <div className="flex flex-col gap-4 pb-6">
        {/* invite */}
        <section className="rounded-2xl border border-line bg-raised p-4">
          <h3 className="font-display text-lg font-semibold text-ink">Invite someone in</h3>
          {ownerProfile?.firstName && (
            <p className="mt-1 text-xs text-ink-soft">
              You share as <span className="font-semibold text-ink">{`${ownerProfile.firstName}${ownerProfile.lastName ? ` ${ownerProfile.lastName}` : ''}`}</span>
              {ownerProfile.handle ? <span className="font-semibold text-ink"> (@{ownerProfile.handle})</span> : null}
            </p>
          )}
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            Type their Bookbound email. They must accept when they sign in — nothing is shared until they do.
          </p>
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
          <button
            type="button"
            onClick={submit}
            disabled={busy || !email.trim()}
            className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-mocha text-sm font-semibold text-cream disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            Send invitation
          </button>
          {notice && <p className="mt-2 text-xs font-medium text-sage" role="status">{notice}</p>}
          {error && <p className="mt-2 text-xs font-medium text-danger" role="alert">{error}</p>}
        </section>

        {/* pending */}
        <section aria-label="Pending invitations">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <UserPlus className="h-4 w-4 text-caramel" /> Pending
          </h3>
          {pending.length === 0 ? (
            <p className="mt-2 text-xs text-ink-soft">No pending invitations — invite someone above.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {pending.map((s) => (
                <li key={s.targetEmail} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{s.targetEmail}</p>
                    <p className="text-[11px] text-ink-soft">Invited as {SHARE_ROLE_LABEL[s.role]} — waiting for them to accept</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => revoke(s.targetEmail)}
                    disabled={revoking === s.targetEmail}
                    className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 text-xs font-semibold text-ink-soft hover:bg-ink/5"
                  >
                    {revoking === s.targetEmail ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserX className="h-3.5 w-3.5" />}
                    Cancel
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* accepted */}
        <section aria-label="People with access">
          <h3 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
            <Check className="h-4 w-4 text-sage" /> With access
          </h3>
          {accepted.length === 0 ? (
            <p className="mt-2 text-xs text-ink-soft">Nobody has been granted access to your library yet.</p>
          ) : (
            <ul className="mt-2 flex flex-col gap-2">
              {accepted.map((s) => (
                <li key={s.targetEmail} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-ink">{s.targetEmail}</p>
                    <p className="text-[11px] text-ink-soft">{SHARE_ROLE_LABEL[s.role]} — access granted</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => revoke(s.targetEmail)}
                    disabled={revoking === s.targetEmail}
                    className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-danger/10 px-2.5 text-xs font-semibold text-danger hover:bg-danger/20 disabled:opacity-50"
                  >
                    {revoking === s.targetEmail ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserX className="h-3.5 w-3.5" />}
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-center text-[11px] text-ink-soft">
          No emails or passwords are sent or shared — only the invitation and the role change once accepted.
        </p>
      </div>
    </Sheet>
  );
}
