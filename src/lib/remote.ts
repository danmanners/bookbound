/**
 * Remote sync adapter (M8) — the ONLY module that talks to Firestore.
 * Keeps the zustand store warm from live remote snapshots and pushes local
 * changes to the remote. NOT unit-tested (needs live Firebase); the pure
 * logic it calls lives in sync.ts.
 *
 * Contract (spec §11): Firestore is the source of truth once signed in;
 * localStorage stays as the offline cache/write-behind. The sync never
 * loops: snapshots applied into the store are marked as originating remotely
 * and are never re-pushed.
 */
import { useBookbound } from '../store/store';
import { getFirebaseBundle } from './firebase';
import type { Book, Copy, LoanEvent, ShelfLocation } from '../lib/model';
import {
  buildFirstUpload,
  diffSnapshot,
  snapshotIsEmpty,
  SETTINGS_DOC_ID,
  type CollectionName,
  type LocalSnapshot
} from './sync';

export interface SyncHandle {
  stop(): void;
}

function currentLocalSnapshot(): LocalSnapshot {
  const s = useBookbound.getState();
  return {
    books: s.books,
    copies: s.copies,
    loanEvents: s.loanEvents,
    locations: s.locations,
    settings: s.settings
  };
}

export async function startSync(uid: string, log: (msg: string) => void): Promise<SyncHandle> {
  // Safety net: a freshly created account may not have flushed yet (race
  // between the sign-up handler and this sync). Wipe untouched demo content
  // before anything else reads the store — never before probing the remote.
  if (useBookbound.getState().isDemoSeed) {
    useBookbound.getState().flushLocalDemoData();
  }
  // The discovery pool is demo-only content and is never synced: it is not
  // part of currentLocalSnapshot, so even flag-less residue would survive
  // the flush above and render demo cards in a signed-in account. Always
  // clear it for signed-in users — a real account never shows the demo deck.
  useBookbound.setState((s) =>
    s.discoverPool.length === 0 && s.dismissed.length === 0
      ? s
      : { discoverPool: [], dismissed: [] }
  );
  const bundle = await getFirebaseBundle();
  const [{ collection, doc, setDoc, deleteDoc, onSnapshot, getDoc }] = await Promise.all([
    import('firebase/firestore')
  ]);
  const firestore = bundle.firestore;
  const root = 'users';
  let applyingRemote = false;
  let lastSynced: LocalSnapshot = currentLocalSnapshot();

  // One-time upload on first sign-in: if the remote has no settings doc,
  // push the whole local collection (spec §11). A fresh user (both empty)
  // uploads the settings doc so the remote gets its marker.
  const settingsRef = doc(firestore, 'users', uid, 'settings', SETTINGS_DOC_ID);
  try {
    let hasRemote = false;
    try {
      const snap = await getDoc(settingsRef);
      hasRemote = snap.exists();
    } catch (err) {
      log(`remote probe failed: ${errMessage(err)}`);
    }
    const local = currentLocalSnapshot();
    if (!hasRemote) {
      if (!snapshotIsEmpty(local)) {
        for (const w of buildFirstUpload(local)) {
          await setDoc(doc(firestore, root, uid, w.collection, w.id), w.data);
        }
        log('first upload complete');
      } else {
        // Fresh user — still write the marker so the probe distinguishes
        // "new user" from "upload in progress".
        await setDoc(settingsRef, { ...local.settings });
        log('settings marker created');
      }
    }
    lastSynced = currentLocalSnapshot();
  } catch (err) {
    // Fall through to live listeners anyway — the probe failure is non-fatal.
    log(`first-upload skipped: ${errMessage(err)}`);
  }

  // --- live listeners ----------------------------------------------------
  const unsubscribers: Array<() => void> = [];

  const listen = <T,>(name: CollectionName, apply: (items: T[]) => void) => {
    const ref = collection(firestore, 'users', uid, name);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as T);
        applyingRemote = true;
        try {
          apply(items);
        } finally {
          applyingRemote = false;
        }
        lastSynced = currentLocalSnapshot();
      },
      (err) => log(`listener ${name} failed: ${errMessage(err)}`)
    );
    unsubscribers.push(unsub);
  };

  listen<Book>('books', (books) => useBookbound.setState({ books }));
  listen<Copy>('copies', (copies) => useBookbound.setState({ copies }));
  listen<LoanEvent>('loans', (loanEvents) => useBookbound.setState({ loanEvents }));
  listen<ShelfLocation>('locations', (locations) => useBookbound.setState({ locations }));

  // Settings: single doc at users/{uid}/settings/app
  const unsubSettings = onSnapshot(
    settingsRef,
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as { goalBooksPerMonth?: unknown; goalPagesPerMonth?: unknown };
      if (
        typeof data.goalBooksPerMonth === 'number' &&
        typeof data.goalPagesPerMonth === 'number'
      ) {
        applyingRemote = true;
        try {
          useBookbound.setState({
            settings: {
              goalBooksPerMonth: data.goalBooksPerMonth,
              goalPagesPerMonth: data.goalPagesPerMonth
            }
          });
        } finally {
          applyingRemote = false;
        }
        lastSynced = currentLocalSnapshot();
      }
    },
    (err) => log(`settings listener failed: ${errMessage(err)}`)
  );
  unsubscribers.push(unsubSettings);

  // --- write-through -----------------------------------------------------
  const pending = new Map<string, { collection: CollectionName; id: string; data: Record<string, unknown> }>();
  const deletes = new Set<string>();
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const queue = (w: { collection: CollectionName; id: string; data: Record<string, unknown> }) => {
    const key = `${w.collection}/${w.id}`;
    pending.set(key, w);
    deletes.delete(key);
  };

  const queueDelete = (d: { collection: CollectionName; id: string }) => {
    const key = `${d.collection}/${d.id}`;
    pending.delete(key);
    deletes.add(key);
  };

  const flush = async () => {
    flushTimer = null;
    if (pending.size === 0 && deletes.size === 0) return;
    const writes = [...pending.values()];
    pending.clear();
    const dels = [...deletes];
    deletes.clear();

    // Writes win over queued deletes for the same doc — the local state is
    // the source of truth for what exists.
    for (const w of writes) deletes.delete(`${w.collection}/${w.id}`);

    for (const w of writes) {
      try {
        await setDoc(doc(firestore, root, uid, w.collection, w.id), w.data);
      } catch (err) {
        log(`write failed (${w.collection}/${w.id}): ${errMessage(err)}`);
      }
    }
    for (const key of dels) {
      const slash = key.indexOf('/');
      const collectionName = key.slice(0, slash) as CollectionName;
      const id = key.slice(slash + 1);
      try {
        await deleteDoc(doc(firestore, root, uid, collectionName, id));
      } catch (err) {
        log(`delete failed (${key}): ${errMessage(err)}`);
      }
    }
  };

  const scheduleFlush = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(() => void flush(), 400);
  };

  const unsubStore = useBookbound.subscribe(() => {
    if (applyingRemote) return;
    const next = currentLocalSnapshot();
    const diff = diffSnapshot(lastSynced, next);
    lastSynced = next;
    if (diff.writes.length === 0 && diff.deletes.length === 0) return;
    for (const w of diff.writes) queue(w);
    for (const d of diff.deletes) queueDelete(d);
    scheduleFlush();
  });

  return {
    stop() {
      unsubStore();
      for (const u of unsubscribers) u();
      if (flushTimer) clearTimeout(flushTimer);
      pending.clear();
      deletes.clear();
    }
  };
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
