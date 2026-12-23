/**
 * Remote library sharing — Firestore adapter (cohabitation).
 *
 * The sharing contract: an invitation lives at top-level `shares/{shareId}`.
 * The target user's acceptance creates a membership doc in its own
 * `users/{targetUid}/memberships/{ownerId}` collection, which the Firestore
 * rules use to grant read access (patron) or read + write access
 * (librarian) to the owner's library. The shares/membership docs are never
 * derived from or duplicated into the local store; the app only reads them.
 *
 * Revocation: the owner deletes the share doc. The rules then cut access on
 * the next read — a stale membership doc left behind by the target is dead
 * weight and is cleaned up by the target-side sync.
 *
 * This module is the only place that reads/writes the `shares` collection.
 */
import { getFirebaseBundle } from './firebase';
import { shareIdFor, isValidEmail, isValidHandle, isValidShare, isValidMembership, resolveLabel, type Share, type Membership, type ShareRole } from './shares';
import type { Profile, ShareBy } from './model';
import type { Book, Copy, LoanEvent, ShelfLocation } from './model';

export interface SharedSnapshot {
  books: Book[];
  copies: Copy[];
  loanEvents: LoanEvent[];
  locations: ShelfLocation[];
}

export interface SharingHandle {
  stop(): void;
}

export interface SharesApply {
  shares: Share[];
  invited: Share[];
  memberships: Membership[];
}

/** Validate + normalize a raw share doc (id was the share id). Accepts the
 * legacy ownerName/ownerHandle shape (shares created before ownerLabel
 * existed — the label is derived for display only). */
export function shareFromDoc(_id: string, data: unknown): Share | null {
  const d = data as Record<string, unknown>;
  if (!d) return null;
  const legacy = !d.ownerLabel && (d.ownerName || d.ownerHandle);
  if (legacy) {
    const legacyLabel = (d.ownerName as string | null)?.trim()
      ? `${(d.ownerName as string).trim()}${(d.ownerHandle as string | null)?.trim() ? ` (@${(d.ownerHandle as string).trim()})` : ''}`
      : ((d.ownerHandle as string | null)?.trim() ? `@${(d.ownerHandle as string).trim()}` : null);
    if (legacyLabel) {
      return shareFromDoc(_id, { ...d, ownerLabel: legacyLabel });
    }
  }
  if (!isValidShare(d)) return null;
  const share: Share = {
    ownerId: d.ownerId as string,
    ownerEmail: d.ownerEmail as string,
    ownerLabel: d.ownerLabel as string,
    targetEmail: typeof d.targetEmail === 'string' ? d.targetEmail : null,
    targetHandle: typeof d.targetHandle === 'string' ? d.targetHandle : null,
    targetUserId: (d.targetUserId as string | null) ?? null,
    role: d.role as ShareRole,
    status: d.status as 'pending' | 'accepted',
    createdAt: d.createdAt as string,
    acceptedAt: (d.acceptedAt as string | null) ?? null
  };
  return share;
}

/** Validate + normalize a raw membership doc (the doc id is the owner id). */
export function membershipFromDoc(id: string, data: unknown): Membership | null {
  const d = data as Record<string, unknown>;
  if (!d || !isValidMembership(d)) return null;
  if (d.ownerId !== id) return null;
  return {
    ownerId: d.ownerId as string,
    role: d.role as ShareRole,
    shareId: d.shareId as string,
    acceptedAt: d.acceptedAt as string
  };
}

/** How an invitation is addressed — by the target's email or by their handle. */
export type InviteMode = 'email' | 'handle';

export interface InviteTarget {
  mode: InviteMode;
  /** Email mode — the target's Bookbound email. */
  email?: string;
  /** Handle mode — the target's @handle (no @ — the rules validate the slug). */
  handle?: string;
}

/** Create an invitation (owner-side). Deterministic doc id — re-inviting the
 * same target for the same owner re-hits the same doc. The client pre-checks
 * for a pending/accepted invite; the rules require a pending share doc. */
export async function inviteToLibrary(
  ownerUid: string,
  ownerEmail: string,
  target: InviteTarget,
  role: ShareRole,
  ownerProfile?: Pick<Profile, 'firstName' | 'lastName' | 'handle'> | null,
  shareBy: ShareBy = 'fullName'
): Promise<{ ok: boolean; shareId?: string; error?: string }> {
  if (target.mode === 'email') {
    const email = target.email?.trim().toLowerCase();
    if (!email || !isValidEmail(email)) return { ok: false, error: 'That email address doesn’t look right.' };
    if (email === ownerEmail.trim().toLowerCase()) return { ok: false, error: 'You can’t share your library with yourself.' };
    const label = resolveLabel(shareBy, ownerProfile, ownerEmail);
    return writeShare(ownerUid, ownerEmail, { label, email }, role);
  }
  const handle = target.handle?.trim().toLowerCase().replace(/^@/, '');
  if (!handle || !isValidHandle(handle)) return { ok: false, error: 'That handle doesn’t look right — handles are lowercase letters, digits, dashes and underscores.' };
  const selfProfileHandle = ownerProfile?.handle?.trim().toLowerCase();
  if (handle === selfProfileHandle) return { ok: false, error: 'You can’t share your library with yourself.' };
  // Inviting by handle — the label defaults to the owner's handle (an email
  // is never shared for a handle invitation — the invite is addressed by handle).
  const label = resolveLabel('handle', ownerProfile, ownerEmail);
  return writeShare(ownerUid, ownerEmail, { label, handle }, role);
}

/** The shared write path — carried on the share so the target sees who
 * shared it — display-only, not used for access control. */
async function writeShare(
  ownerUid: string,
  ownerEmail: string,
  address: { label: string; email?: string; handle?: string },
  role: ShareRole
): Promise<{ ok: boolean; shareId?: string; error?: string }> {
  const targetKey = address.email ?? address.handle!;
  const bundle = await getFirebaseBundle();
  const { doc, setDoc, getDoc } = await import('firebase/firestore');
  const shareId = shareIdFor(ownerUid, targetKey);
  const ref = doc(bundle.firestore, 'shares', shareId);
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      const existingShare = shareFromDoc(shareId, existing.data());
      if (existingShare?.status === 'pending') return { ok: false, error: 'An invitation to this target is already pending.' };
      if (existingShare?.status === 'accepted') return { ok: false, error: 'This person already has access — revoke it first if you want to re-share.' };
    }
    await setDoc(ref, {
      ownerId: ownerUid,
      ownerEmail,
      ownerLabel: address.label,
      ...(address.email ? { targetEmail: address.email } : {}),
      ...(address.handle ? { targetHandle: address.handle } : {}),
      targetUserId: null,
      role,
      status: 'pending',
      createdAt: new Date().toISOString(),
      acceptedAt: null
    });
    return { ok: true, shareId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** The target key the invite was addressed to — email or handle — used for
 * the deterministic share id. */
function targetKey(share: Share): string {
  return (share.targetEmail ?? share.targetHandle) as string;
}

/** The target accepts the invitation: flips the share to accepted and creates
 * the membership token in its own collection. */
export async function acceptShare(share: Share, targetUid: string): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, updateDoc, setDoc } = await import('firebase/firestore');
  const shareId = shareIdFor(share.ownerId, targetKey(share));
  try {
    await updateDoc(doc(bundle.firestore, 'shares', shareId), {
      status: 'accepted',
      targetUserId: targetUid,
      acceptedAt: new Date().toISOString()
    });
    await setDoc(doc(bundle.firestore, 'users', targetUid, 'memberships', share.ownerId), {
      ownerId: share.ownerId,
      role: share.role,
      shareId,
      acceptedAt: new Date().toISOString()
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** The target drops a pending invitation (declined). */
export async function declineShare(share: Share): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, deleteDoc } = await import('firebase/firestore');
  const shareId = shareIdFor(share.ownerId, targetKey(share));
  try {
    await deleteDoc(doc(bundle.firestore, 'shares', shareId));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** The owner revokes a share — the rules cut access at the next read. */
export async function revokeShare(share: Share): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, deleteDoc } = await import('firebase/firestore');
  const shareId = shareIdFor(share.ownerId, targetKey(share));
  try {
    await deleteDoc(doc(bundle.firestore, 'shares', shareId));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Live listeners for the sharing state: owner-side invites, incoming
 * pending invitations, and the target-side memberships. Also sweeps dead
 * membership docs whose shares were revoked by the owner. */
export async function startSharing(
  uid: string,
  email: string,
  apply: (s: SharesApply) => void,
  log: (msg: string) => void,
  handle?: string
): Promise<SharingHandle> {
  const bundle = await getFirebaseBundle();
  const { collection, query, where, onSnapshot } = await import('firebase/firestore');
  const firestore = bundle.firestore;
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedHandle = handle?.trim().toLowerCase().replace(/^@/, '') || null;

  let current: SharesApply = { shares: [], invited: [], memberships: [] };
  const listeners: Array<() => void> = [];
  const invitedByEmail = new Map<string, Share>();
  const invitedByHandle = new Map<string, Share>();

  const mergeInvited = () => {
    const byId = new Map<string, Share>();
    for (const s of invitedByEmail.values()) byId.set(shareIdFor(s.ownerId, s.targetEmail ?? s.targetHandle ?? ''), s);
    for (const s of invitedByHandle.values()) byId.set(shareIdFor(s.ownerId, s.targetEmail ?? s.targetHandle ?? ''), s);
    current = { ...current, invited: [...byId.values()] };
    push();
  };

  const push = () => {
    apply({ ...current });
  };

  // Owner-side invites (pending + accepted)
  const ownerQuery = query(collection(firestore, 'shares'), where('ownerId', '==', uid));
  listeners.push(onSnapshot(ownerQuery, (snap) => {
    current = { ...current, shares: snap.docs.map((d) => shareFromDoc(d.id, d.data())).filter((s): s is Share => s !== null) };
    push();
  }, (err) => log(`owner shares listener failed: ${errMessage(err)}`)));

  // Shares addressed to me by email — pending (accept/decline in the UI) and
  // accepted (the shared-with-me list)
  const emailQuery = query(collection(firestore, 'shares'), where('targetEmail', '==', normalizedEmail));
  listeners.push(onSnapshot(emailQuery, (snap) => {
    invitedByEmail.clear();
    for (const d of snap.docs) {
      const s = shareFromDoc(d.id, d.data());
      if (s) invitedByEmail.set(shareIdFor(s.ownerId, s.targetEmail ?? ''), s);
    }
    mergeInvited();
  }, (err) => log(`invites listener failed: ${errMessage(err)}`)));

  // Shares addressed to me by handle — only queried when the target has a handle
  if (normalizedHandle) {
    const handleQuery = query(collection(firestore, 'shares'), where('targetHandle', '==', normalizedHandle));
    listeners.push(onSnapshot(handleQuery, (snap) => {
      invitedByHandle.clear();
      for (const d of snap.docs) {
        const s = shareFromDoc(d.id, d.data());
        if (s) invitedByHandle.set(shareIdFor(s.ownerId, s.targetHandle ?? ''), s);
      }
      mergeInvited();
    }, (err) => log(`handle invites listener failed: ${errMessage(err)}`)));
  }

  // Memberships (target-side) — each has a shareId pointing at its share
  const memQuery = query(collection(firestore, 'users', uid, 'memberships'));
  listeners.push(onSnapshot(memQuery, (snap) => {
    current = { ...current, memberships: snap.docs.map((d) => membershipFromDoc(d.id, d.data())).filter((m): m is Membership => m !== null) };
    void cleanupStaleMemberships(uid, current.memberships).catch(() => {});
    push();
  }, (err) => log(`memberships listener failed: ${errMessage(err)}`)));

  const stop = () => {
    for (const u of listeners) u();
  };
  return { stop };
}

// A pending share might be revoked while the target is offline; sweep
// membership docs whose share is gone. Cheap, best-effort, never throws.
async function cleanupStaleMemberships(targetUid: string, memberships: Membership[]) {
  const bundle = await getFirebaseBundle();
  const { getDoc, deleteDoc, doc } = await import('firebase/firestore');
  const firestore = bundle.firestore;
  for (const m of memberships) {
    try {
      const snap = await getDoc(doc(firestore, 'shares', m.shareId));
      if (!snap.exists()) {
        await deleteDoc(doc(firestore, 'users', targetUid, 'memberships', m.ownerId));
      }
    } catch {
      // Inherently re-checked next load — nothing to do here.
    }
  }
}

/** Live subscription to another user's library (books/copies/loans/locations).
 * Reads go through the same rules as every other reader; the component wires
 * the result into whatever UI it needs. No local persistence — the shared
 * library is never cached in localStorage. */
export async function listenSharedLibrary(
  ownerId: string,
  onUpdate: (snapshot: SharedSnapshot) => void,
  log: (msg: string) => void
): Promise<SharingHandle> {
  const bundle = await getFirebaseBundle();
  const { collection, onSnapshot } = await import('firebase/firestore');
  const firestore = bundle.firestore;
  const state = { books: [] as Book[], copies: [] as Copy[], loanEvents: [] as LoanEvent[], locations: [] as ShelfLocation[] };
  const listeners: Array<() => void> = [];
  const notify = () => onUpdate({ ...state });
  const listen = <T>(name: string, apply: (items: T[]) => void) => {
    const unsub = onSnapshot(
      collection(firestore, 'users', ownerId, name),
      (snap) => {
        apply(snap.docs.map((d) => d.data() as T));
        notify();
      },
      (err) => log(`shared ${name} listener failed: ${errMessage(err)}`)
    );
    listeners.push(unsub);
  };
  listen<Book>('books', (items) => { state.books = items; });
  listen<Copy>('copies', (items) => { state.copies = items; });
  listen<LoanEvent>('loans', (items) => { state.loanEvents = items; });
  listen<ShelfLocation>('locations', (items) => { state.locations = items; });
  return { stop: () => { for (const u of listeners) u(); } };
}

/** Librarian write: checkout a copy on the owner's library. */
export async function shareCheckout(
  ownerId: string,
  copy: Copy,
  borrower: string,
  dueDate: string | null,
  atIso: string
): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, setDoc, addDoc, collection } = await import('firebase/firestore');
  try {
    await setDoc(doc(bundle.firestore, 'users', ownerId, 'copies', copy.id), {
      ...copy,
      status: 'checked-out',
      borrower,
      dueDate
    });
    await addDoc(collection(bundle.firestore, 'users', ownerId, 'loans'), {
      id: `le-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      copyId: copy.id,
      kind: 'out',
      by: borrower,
      at: atIso,
      note: dueDate ? `due ${dueDate}` : undefined
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Librarian write: return a copy on the owner's library. */
export async function shareReturn(
  ownerId: string,
  copy: Copy,
  atIso: string
): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, setDoc, addDoc, collection } = await import('firebase/firestore');
  try {
    await setDoc(doc(bundle.firestore, 'users', ownerId, 'copies', copy.id), {
      ...copy,
      status: 'owned',
      borrower: null,
      dueDate: null
    });
    await addDoc(collection(bundle.firestore, 'users', ownerId, 'loans'), {
      id: `le-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
      copyId: copy.id,
      kind: 'return',
      by: copy.borrower ?? '?',
      at: atIso
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

/** Librarian add — writes a book to the OWNER's library. */
export async function shareAddBook(ownerId: string, book: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, setDoc } = await import('firebase/firestore');
  try {
    await setDoc(doc(bundle.firestore, 'users', ownerId, 'books', book.id as string), {
      ...book,
      id: book.id,
      createdAt: book.createdAt ?? new Date().toISOString()
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Librarian edit — patches a book in the OWNER's library (id/createdAt are never changed). */
export async function shareUpdateBook(ownerId: string, bookId: string, patch: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, setDoc, getDoc } = await import('firebase/firestore');
  try {
    const ref = doc(bundle.firestore, 'users', ownerId, 'books', bookId);
    const snap = await getDoc(ref);
    if (!snap.exists()) return { ok: false, error: 'That book is no longer in the shared library.' };
    const base = snap.data() as Record<string, unknown>;
    const rest = { ...patch };
    delete rest.id;
    delete rest.createdAt;
    await setDoc(ref, { ...base, ...rest });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Librarian delete — removes the book and every copy + loan event that references it. */
export async function shareDeleteBook(ownerId: string, bookId: string): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, deleteDoc, collection, query, where, getDocs } = await import('firebase/firestore');
  try {
    const copiesRef = collection(bundle.firestore, 'users', ownerId, 'copies');
    const snap = await getDocs(query(copiesRef, where('bookId', '==', bookId)));
    const copyIds = snap.docs.map((d) => d.id);
    const loanRef = collection(bundle.firestore, 'users', ownerId, 'loans');
    for (const copyId of copyIds) {
      const loanSnap = await getDocs(query(loanRef, where('copyId', '==', copyId)));
      for (const d of loanSnap.docs) await deleteDoc(d.ref);
    }
    for (const d of snap.docs) await deleteDoc(d.ref);
    await deleteDoc(doc(bundle.firestore, 'users', ownerId, 'books', bookId));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Librarian add — creates a physical copy for a book in the OWNER's library. */
export async function shareAddCopy(ownerId: string, copy: Record<string, unknown>): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, setDoc } = await import('firebase/firestore');
  try {
    await setDoc(doc(bundle.firestore, 'users', ownerId, 'copies', copy.id as string), {
      ...copy,
      id: copy.id,
      createdAt: copy.createdAt ?? new Date().toISOString()
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Target leaves an accepted (or pending) share — deletes the share itself,
 * then the membership token. Revocation cuts access at the next read. */
export async function leaveShare(share: Share, targetUid: string): Promise<{ ok: boolean; error?: string }> {
  const bundle = await getFirebaseBundle();
  const { doc, deleteDoc } = await import('firebase/firestore');
  const shareId = shareIdFor(share.ownerId, targetKey(share));
  try {
    await deleteDoc(doc(bundle.firestore, 'shares', shareId));
    await deleteDoc(doc(bundle.firestore, 'users', targetUid, 'memberships', share.ownerId)).catch(() => {
      // The membership delete is best-effort — the share is gone, access is cut.
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** One-shot read of a shared library's shelves — for the add-book form's
 * "add to a shelf" picker. Reads go through the same rules as every other
 * reader; no caching. */
export async function getSharedLocations(ownerId: string): Promise<ShelfLocation[]> {
  const bundle = await getFirebaseBundle();
  const { collection, getDocs } = await import('firebase/firestore');
  const snap = await getDocs(collection(bundle.firestore, 'users', ownerId, 'locations'));
  return snap.docs.map((d) => d.data() as ShelfLocation);
}
