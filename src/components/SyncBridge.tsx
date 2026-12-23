/**
 * Starts Firestore sync for the signed-in user (spec §11). Additive — the
 * app stays fully local when signed out or when Firebase is not configured.
 * Renders nothing; owns the sync lifecycle.
 */
import { useEffect } from 'react';
import { useAuth } from '../lib/authContext';
import { useSyncStatus } from '../lib/syncState';

export default function SyncBridge() {
  const { user, configured } = useAuth();
  const setPhase = useSyncStatus((s) => s.setPhase);

  useEffect(() => {
    if (!configured) {
      setPhase('unconfigured');
      return;
    }
    if (!user) {
      setPhase('local');
      return;
    }
    let stop: (() => void) | undefined;
    let cancelled = false;
    const uid = user.uid;
    (async () => {
      setPhase('connecting');
      try {
        const { startSync } = await import('../lib/remote');
        const handle = await startSync(uid, () => {});
        if (cancelled) {
          handle.stop();
          return;
        }
        stop = handle.stop;
        setPhase('synced');
      } catch (err) {
        if (!cancelled) setPhase('error', err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
      setPhase('local');
    };
  }, [user, configured, setPhase]);

  return null;
}
