/**
 * Library sharing (cohabitation) — pure types and rules.
 *
 * A share invites another person to read (Patron) or manage (Librarian) a
 * library. The shares collection is top-level: `shares/{shareId}` — it is
 * readable by the owner and by the target (by email). Acceptance is an
 * explicit in-app flow: the target sees the invitation and accepts — no
 * email is sent. On accept, the target creates a membership doc in its own
 * `users/{targetUid}/memberships/{ownerId}` which grants the library read
 * access (and Librarian write access) via the Firestore rules.
 */

export type ShareRole = 'librarian' | 'patron';
export type ShareStatus = 'pending' | 'accepted';

export interface Share {
  ownerId: string;
  ownerEmail: string;
  targetEmail: string;
  targetUserId: string | null;
  role: ShareRole;
  status: ShareStatus;
  createdAt: string;
  acceptedAt: string | null;
  /** Owner's display name at invite time (optional — not required for sharing). */
  ownerName?: string | null;
  /** Owner's @handle at invite time (optional). */
  ownerHandle?: string | null;
}

/** A membership grant — lives in the TARGET user's own collection. */
export interface Membership {
  ownerId: string;
  role: ShareRole;
  shareId: string;
  acceptedAt: string;
}

export const SHARE_ROLES: ShareRole[] = ['librarian', 'patron'];

export const SHARE_ROLE_LABEL: Record<ShareRole, string> = {
  librarian: 'Librarian',
  patron: 'Patron'
};

export const SHARE_ROLE_DESCRIPTION: Record<ShareRole, string> = {
  librarian: 'Can view and manage the shared library — checkout, return, and edit books.',
  patron: 'Can view the shared library. Read-only.'
};

/** Lenient email check — the client pre-validates; the rules re-validate. */
export function isValidEmail(s: string): boolean {
  const t = s.trim().toLowerCase();
  if (t.length < 3 || t.length > 200) return false;
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(t);
}

/** Structural validation mirroring the Firestore rules — keep both aligned. */
export function isValidShare(d: unknown): d is Share {
  const s = d as Record<string, unknown>;
  if (!s || typeof s !== 'object') return false;
  return (
    typeof s.ownerId === 'string' && s.ownerId.length > 0 && s.ownerId.length <= 64 &&
    typeof s.ownerEmail === 'string' && s.ownerEmail.length <= 200 && isValidEmail(s.ownerEmail) &&
    typeof s.targetEmail === 'string' && isValidEmail(s.targetEmail) &&
    (s.status === 'pending' || s.status === 'accepted') &&
    (s.role === 'librarian' || s.role === 'patron') &&
    typeof s.createdAt === 'string' && s.createdAt.length <= 40 &&
    (s.targetUserId === null || (typeof s.targetUserId === 'string' && s.targetUserId.length <= 64)) &&
    (s.acceptedAt === null || typeof s.acceptedAt === 'string') &&
    (s.ownerName === undefined || s.ownerName === null || (typeof s.ownerName === 'string' && s.ownerName.length <= 100)) &&
    (s.ownerHandle === undefined || s.ownerHandle === null || (typeof s.ownerHandle === 'string' && s.ownerHandle.length <= 60 && /^[a-z0-9_-]*$/.test(s.ownerHandle))) &&
    // pending ⇒ acceptedAt null; accepted ⇒ targetUserId set
    (s.status === 'pending'
      ? s.targetUserId === null && s.acceptedAt === null
      : typeof s.targetUserId === 'string' && typeof s.acceptedAt === 'string')
  );
}

export function isValidMembership(d: unknown): d is Membership {
  const m = d as Record<string, unknown>;
  if (!m || typeof m !== 'object') return false;
  return (
    typeof m.ownerId === 'string' && m.ownerId.length > 0 && m.ownerId.length <= 64 &&
    (m.role === 'librarian' || m.role === 'patron') &&
    typeof m.shareId === 'string' && m.shareId.length > 0 && m.shareId.length <= 64 &&
    typeof m.acceptedAt === 'string' && m.acceptedAt.length <= 40
  );
}

/** Display label for who shared the library — name + handle, or the email. */
export function sharedByLabel(share: Pick<Share, 'ownerName' | 'ownerHandle' | 'ownerEmail'>): string {
  const base = share.ownerName?.trim() ? share.ownerName.trim() : share.ownerEmail;
  const handle = share.ownerHandle?.trim() ? `@${share.ownerHandle.trim()}` : null;
  return handle ? `${base} (${handle})` : base;
}

/** Deterministic share id — the same owner + target email always invites the same doc. */
export function shareIdFor(ownerId: string, targetEmail: string): string {
  const slug = targetEmail.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  return `${ownerId}__${slug}`;
}
