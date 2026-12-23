import type { Profile, ShareBy } from './model';

/**
 * Library sharing (cohabitation) — pure types and rules.
 *
 * A share invites another person to read (Patron) or manage (Librarian) a
 * library. The shares collection is top-level: `shares/{shareId}` — it is
 * readable by the owner and by the target (by email or by @handle).
 * Acceptance is an explicit in-app flow: the target sees the invitation and
 * accepts — no email is sent. On accept, the target creates a membership
 * doc in its own `users/{targetUid}/memberships/{ownerId}` which grants the
 * library read access (and Librarian write access) via the Firestore rules.
 */

export type ShareRole = 'librarian' | 'patron';
export type ShareStatus = 'pending' | 'accepted';

export interface Share {
  ownerId: string;
  ownerEmail: string;
  /** Frozen display identity — the resolved "Shared by" label at invite time.
   * Always present — falls back to ownerEmail — never empty. */
  ownerLabel: string;
  /** Email invites — the target is identified by email. */
  targetEmail?: string | null;
  /** Handle invites — the target is identified by @handle. */
  targetHandle?: string | null;
  targetUserId: string | null;
  role: ShareRole;
  status: ShareStatus;
  createdAt: string;
  acceptedAt: string | null;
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

/** Handle slug used in share ids and rules — handle = [a-z0-9_-] — already id-safe. */
export function isValidHandle(s: unknown): boolean {
  return typeof s === 'string' && s.length > 0 && s.length <= 30 && /^[a-z0-9_-]+$/.test(s);
}

/** Structural validation mirroring the Firestore rules — keep both aligned. */
export function isValidShare(d: unknown): d is Share {
  const s = d as Record<string, unknown>;
  if (!s || typeof s !== 'object') return false;
  const hasEmail = typeof s.targetEmail === 'string' && isValidEmail(s.targetEmail);
  const hasHandle = isValidHandle(s.targetHandle);
  // exactly one target — an invitation is addressed by email or by handle
  const exactlyOne = (hasEmail && s.targetHandle == null) || (hasHandle && s.targetEmail == null);
  const label = s.ownerLabel;
  return (
    typeof s.ownerId === 'string' && s.ownerId.length > 0 && s.ownerId.length <= 64 &&
    typeof s.ownerEmail === 'string' && s.ownerEmail.length <= 200 && isValidEmail(s.ownerEmail) &&
    typeof label === 'string' && label.trim().length > 0 && label.length <= 100 &&
    exactlyOne &&
    (s.status === 'pending' || s.status === 'accepted') &&
    (s.role === 'librarian' || s.role === 'patron') &&
    typeof s.createdAt === 'string' && s.createdAt.length <= 40 &&
    (s.targetUserId === null || (typeof s.targetUserId === 'string' && s.targetUserId.length <= 64)) &&
    (s.acceptedAt === null || typeof s.acceptedAt === 'string') &&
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

/** Resolve the owner's display label per the owner's "shareBy" setting.
 * Always resolves to something useful — never an empty string — email is
 * the last-resort fallback (the invitation is always addressed by email or
 * handle, and the owner always has an email). */
export function resolveLabel(shareBy: ShareBy, profile: Pick<Profile, 'firstName' | 'lastName' | 'handle'> | null | undefined, fallbackEmail: string): string {
  const first = profile?.firstName?.trim() ?? '';
  const last = profile?.lastName?.trim() ?? '';
  const handle = profile?.handle?.trim() ?? '';
  const full = `${first} ${last}`.trim();
  switch (shareBy) {
    case 'email':
      return fallbackEmail;
    case 'firstName':
      return first || full || (handle ? `@${handle}` : '') || fallbackEmail;
    case 'fullName':
      return full || first || (handle ? `@${handle}` : '') || fallbackEmail;
    case 'handle':
      return handle ? `@${handle}` : (full || first || fallbackEmail);
  }
}

/** Display label for who shared the library. Prefers the label frozen at
 * invite time; derives from the legacy ownerName/ownerHandle fields for
 * shares created before ownerLabel existed. */
export function sharedByLabel(share: Pick<Share, 'ownerLabel' | 'ownerEmail'> & { ownerName?: string | null; ownerHandle?: string | null }): string {
  if (share.ownerLabel?.trim()) return share.ownerLabel.trim();
  const base = share.ownerName?.trim() ? share.ownerName.trim() : share.ownerEmail;
  const handle = share.ownerHandle?.trim() ? `@${share.ownerHandle.trim()}` : null;
  return handle ? `${base} (${handle})` : base;
}

/** The target's identity as the owner sees it — the email, or the @handle. */
export function targetDisplay(share: Pick<Share, 'targetEmail' | 'targetHandle'>): string {
  return share.targetEmail ?? (share.targetHandle ? `@${share.targetHandle}` : '');
}

/** Deterministic share id — the same owner + target always invites the same doc. */
export function shareIdFor(ownerId: string, targetKey: string): string {
  const slug = targetKey.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '_');
  return `${ownerId}__${slug}`;
}
