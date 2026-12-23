/**
 * Aggregates the shared books of every library this user co-manages or
 * views. Each membership is matched to its accepted share (for the owner's
 * display name) and each owner's library streams live — never cached.
 *
 * Rows are tagged with their owner so the Library can render them inline
 * with a "Shared by" chip instead of hiding them in a separate section.
 */
import { useEffect, useMemo, useState } from 'react';
import { useBookbound } from '../store/store';
import { listenSharedLibrary, type SharedSnapshot } from './shared';
import { sharedByLabel, type ShareRole } from './shares';
import type { Book } from './model';

export interface SharedBookRow extends Book {
  ownerId: string;
  ownerLabel: string;
  role: ShareRole;
}

export function useSharedLibraryBooks(): SharedBookRow[] {
  const memberships = useBookbound((s) => s.memberships);
  const invited = useBookbound((s) => s.invited);
  const [snapshots, setSnapshots] = useState<Map<string, SharedSnapshot>>(new Map());

  const ownerIds = useMemo(
    () => Array.from(new Set(memberships.map((m) => m.ownerId))).sort(),
    [memberships]
  );

  useEffect(() => {
    if (ownerIds.length === 0) return;
    let cancelled = false;
    const handles: { stop(): void }[] = [];
    for (const ownerId of ownerIds) {
      void listenSharedLibrary(
        ownerId,
        (snap) => {
          if (cancelled) return;
          setSnapshots((prev) => {
            if (prev.get(ownerId) === snap) return prev;
            const next = new Map(prev);
            next.set(ownerId, snap);
            return next;
          });
        },
        () => {}
      ).then((h) => {
        if (cancelled) h.stop();
        else handles.push(h);
      }).catch(() => {});
    }
    return () => {
      cancelled = true;
      for (const h of handles) h.stop();
    };
  }, [ownerIds]);

  return useMemo(() => {
    const rows: SharedBookRow[] = [];
    for (const membership of memberships) {
      const share = invited.find((s) => s.ownerId === membership.ownerId && s.status === 'accepted');
      const ownerLabel = share ? sharedByLabel(share) : membership.ownerId.slice(0, 8);
      const snap = snapshots.get(membership.ownerId);
      if (!snap) continue;
      for (const book of snap.books) {
        rows.push({ ...book, ownerId: membership.ownerId, ownerLabel, role: membership.role });
      }
    }
    return rows;
  }, [memberships, invited, snapshots]);
}
