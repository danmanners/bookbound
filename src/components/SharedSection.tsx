import { useState } from 'react';
import { Users, UserCheck, UserX, Loader2 } from 'lucide-react';
import { useBookbound } from '../store/store';
import { sharedByLabel } from '../lib/shares';
import { acceptShare, declineShare } from '../lib/shared';
import { useAuth } from '../lib/authContext';
import { SHARE_ROLE_LABEL } from '../lib/shares';

/**
 * Home — pending invitations (actionable banner). Shared libraries are
 * listed inline in the Library view (tagged "Shared by"), not as a separate
 * section.
 */
export default function SharedSection() {
  const invited = useBookbound((s) => s.invited);
  const { user } = useAuth();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!user) return null;

  const pending = invited.filter((s) => s.status === 'pending');

  if (pending.length === 0) return null;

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
                  <p className="truncate text-sm font-semibold text-ink">{sharedByLabel(share)}</p>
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

    </div>
  );
}
