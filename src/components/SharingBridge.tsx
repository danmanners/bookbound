/**
 * Live library-sharing listeners — mirrors SyncBridge. Renders nothing;
 * owns the sharing lifecycle for the signed-in user. Additive: the app
 * stays fully local for signed-out users.
 */
import { useEffect } from 'react';
import { useAuth } from '../lib/authContext';
import { useBookbound } from '../store/store';

export default function SharingBridge() {
  const { user, configured } = useAuth();
  const profile = useBookbound((s) => s.settings.profile);
  const setShares = useBookbound((s) => s.setShares);
  const setInvited = useBookbound((s) => s.setInvited);
  const setMemberships = useBookbound((s) => s.setMemberships);
  const clearSharing = useBookbound((s) => s.clearSharing);
  const targetHandle = profile?.handle ?? undefined;

  useEffect(() => {
    if (!configured || !user || !user.email) {
      clearSharing();
      return;
    }
    let stop: (() => void) | undefined;
    let cancelled = false;
    const uid = user.uid;
    const email = user.email;
    (async () => {
      const { startSharing } = await import('../lib/shared');
      const handle = await startSharing(uid, email, (s) => {
        setShares(s.shares);
        setInvited(s.invited);
        setMemberships(s.memberships);
      }, () => {}, targetHandle);
      if (cancelled) {
        handle.stop();
        return;
      }
      stop = handle.stop;
    })();
    return () => {
      cancelled = true;
      stop?.();
      clearSharing();
    };
  }, [user, configured, targetHandle, setShares, setInvited, setMemberships, clearSharing]);

  return null;
}
