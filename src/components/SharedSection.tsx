import { useState } from 'react';
import { Users, UserCheck, UserX, Loader2, BookOpen } from 'lucide-react';
import { useBookbound } from '../store/store';
import { acceptShare, declineShare } from '../lib/shared';
import { useAuth } from '../lib/authContext';
import { useNavigate } from 'react-router-dom';
import { SHARE_ROLE_LABEL } from '../lib/shares';

/**
 * Home — pending invitations + shared libraries.
 *
 * Pending invitations come first (they're actionable); the accepted shared
 * libraries below let you jump straight into co-managed collections.
 */
export default function SharedSection() {
  const invited = useBookbound((s) => s.invited);
  const memberships = useBookbound((s) => s.memberships);
  const { user } = useAuth();
  const navigate = useNavigate();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const pending = invited.filter((s) => s.status === 'pending');
  const acceptedShares = invited.filter((s) => s.status === 'accepted');

  if (pending.length === 0 && memberships.length === 0) return null;

  const act = async (shareId: string, action: 'accept' | 'decline', share: (typeof invited)[number]) => {
    if (busyId) return;
    setBusyId(shareId);
    setError(null);
    try {
      if (action === 'accept') {
        const r = await acceptShare(share, user.uid);
        if (!r.ok && r.error) setError(r.error);
      } else {
        const r = await declineShare(share);
        if (!r.ok && r.error) setError(r.error);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {pending.length > 0 && (
        <section aria-label="Invitations" className="rounded-2xl border border-caramel/50 bg-caramel/10 p-3">
          {pending.map((share) => {
            const sid = share.ownerId;
            return (
              <div key={sid} className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-caramel text-cream">
                  <Users className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{share.ownerEmail}</p>
                  <p className="text-[11px] text-ink-soft">
                    wants to share their library — {SHARE_ROLE_LABEL[share.role]}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void act(sid, 'accept', share)}
                  disabled={busyId === sid}
                  className="flex h-9 items-center gap-1 rounded-xl bg-sage px-3 text-xs font-semibold text-cream disabled:opacity-50"
                >
                  {busyId === sid ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />} Accept
                </button>
                <button
                  type="button"
                  onClick={() => void act(sid, 'decline', share)}
                  disabled={busyId === sid}
                  className="flex h-9 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink-soft disabled:opacity-50"
                >
                  <UserX className="h-3.5 w-3.5" /> Decline
                </button>
              </div>
            );
          })}
          {error && <p className="mt-1 text-xs font-medium text-danger" role="alert">{error}</p>}
        </section>
      )}

      {memberships.length > 0 && (
        <section aria-label="Shared with me">
          <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wider text-ink-soft">
            <span className="inline-flex items-center gap-1.5"><Users className="h-3.5 w-3.5" /> Shared with me</span>
          </h2>
          <ul className="flex flex-col gap-2">
            {memberships.map((m) => {
              const share = acceptedShares.find((s) => s.ownerId === m.ownerId && s.status === 'accepted');
              const ownerLabel = share?.ownerEmail ?? m.ownerId.slice(0, 8);
              return (
                <li key={m.ownerId}>
                  <button
                    type="button"
                    onClick={() => navigate(`/shared/${m.ownerId}`)}
                    className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition-transform hover:scale-[1.01]"
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-mocha text-cream">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-ink">Shared library</span>
                      <span className="block text-xs text-ink-soft">{ownerLabel}</span>
                    </span>
                    <span className="shrink-0 rounded-full bg-caramel/15 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-caramel">
                      {SHARE_ROLE_LABEL[m.role]}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
