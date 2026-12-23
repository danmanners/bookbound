import { describe, it, expect } from 'vitest';
import { isValidEmail, isValidShare, isValidMembership, shareIdFor, sharedByLabel, targetDisplay, resolveLabel, SHARE_ROLES } from './shares';

const pending = {
  ownerId: 'owner-1',
  ownerEmail: 'owner@example.com',
  ownerLabel: 'Dan Manners',
  targetEmail: 'partner@example.com',
  targetUserId: null,
  role: 'librarian',
  status: 'pending',
  createdAt: '2026-01-01T00:00:00.000Z',
  acceptedAt: null
} as const;

describe('isValidEmail', () => {
  it('accepts normal emails', () => {
    expect(isValidEmail('a@b.co')).toBe(true);
    expect(isValidEmail('  jane.doe+tag@example.org  ')).toBe(true);
  });
  it('rejects junk', () => {
    expect(isValidEmail('')).toBe(false);
    expect(isValidEmail('nope')).toBe(false);
    expect(isValidEmail('a@b')).toBe(false);
    expect(isValidEmail('a b@c.d')).toBe(false);
  });
});

describe('shareIdFor', () => {
  it('is deterministic for the same owner + target email', () => {
    expect(shareIdFor('o1', 'partner@example.com')).toBe(shareIdFor('o1', 'partner@example.com'));
    expect(shareIdFor('o1', 'Partner@Example.com')).toBe(shareIdFor('o1', 'partner@example.com'));
  });
  it('differs by owner or target email', () => {
    expect(shareIdFor('o1', 'a@b.co')).not.toBe(shareIdFor('o2', 'a@b.co'));
    expect(shareIdFor('o1', 'a@b.co')).not.toBe(shareIdFor('o1', 'b@b.co'));
  });
  it('sanitizes non-safe characters', () => {
    expect(shareIdFor('o', 'a-b+c@d.co')).toBe('o__a-b_c_d.co');
  });
});

describe('isValidShare', () => {
  it('accepts a pending invitation', () => {
    expect(isValidShare(pending)).toBe(true);
  });
  it('accepts an accepted share with targetUserId + acceptedAt', () => {
    expect(isValidShare({ ...pending, status: 'accepted', targetUserId: 't1', acceptedAt: '2026-01-01T00:01:00.000Z' })).toBe(true);
  });
  it('rejects an accepted share that is missing targetUserId', () => {
    expect(isValidShare({ ...pending, status: 'accepted', targetUserId: null, acceptedAt: '2026-01-01T00:01:00.000Z' })).toBe(false);
  });
  it('rejects a pending share that carries targetUserId', () => {
    expect(isValidShare({ ...pending, targetUserId: 't1', status: 'pending' })).toBe(false);
  });
  it('rejects bad roles / status / email shapes', () => {
    expect(isValidShare({ ...pending, role: 'admin' })).toBe(false);
    expect(isValidShare({ ...pending, status: 'revoked' })).toBe(false);
    expect(isValidShare({ ...pending, targetEmail: 'nope' })).toBe(false);
  });
});

describe('isValidMembership', () => {
  it('accepts a valid membership', () => {
    expect(isValidMembership({ ownerId: 'owner-1', role: 'patron', shareId: 's-1', acceptedAt: '2026-01-01T00:01:00.000Z' })).toBe(true);
  });
  it('rejects invalid shapes', () => {
    expect(isValidMembership({ ownerId: '', role: 'patron', shareId: 's-1', acceptedAt: 'x' })).toBe(false);
    expect(isValidMembership({ ownerId: 'o', role: 'owner', shareId: 's-1', acceptedAt: 'x' })).toBe(false);
    expect(isValidMembership({ ownerId: 'o', role: 'patron', shareId: '', acceptedAt: 'x' })).toBe(false);
  });
});

describe('SHARE_ROLES', () => {
  it('offers librarian and patron', () => {
    expect(SHARE_ROLES).toEqual(['librarian', 'patron']);
  });
});

describe('isValidShare', () => {
  it('accepts the pending share (email invite)', () => {
    expect(isValidShare(pending)).toBe(true);
  });
  it('accepts a handle invite', () => {
    expect(isValidShare({ ...pending, targetEmail: null, targetHandle: 'partner' })).toBe(true);
  });
  it('rejects an invite addressed by BOTH email and handle', () => {
    expect(isValidShare({ ...pending, targetHandle: 'partner' })).toBe(false);
  });
  it('rejects an invite addressed by neither', () => {
    expect(isValidShare({ ...pending, targetEmail: null })).toBe(false);
  });
  it('rejects a malformed handle', () => {
    expect(isValidShare({ ...pending, targetEmail: null, targetHandle: 'not a handle!' })).toBe(false);
  });
  it('rejects an empty label', () => {
    expect(isValidShare({ ...pending, ownerLabel: '' })).toBe(false);
  });
});

describe('resolveLabel', () => {
  const profile = { firstName: 'Dan', lastName: 'Manners', handle: 'danmanners' };
  it('email — returns the owner email', () => {
    expect(resolveLabel('email', profile, 'owner@example.com')).toBe('owner@example.com');
  });
  it('firstName — returns the first name', () => {
    expect(resolveLabel('firstName', profile, 'owner@example.com')).toBe('Dan');
  });
  it('fullName — returns the full name', () => {
    expect(resolveLabel('fullName', profile, 'owner@example.com')).toBe('Dan Manners');
  });
  it('handle — returns the @handle', () => {
    expect(resolveLabel('handle', profile, 'owner@example.com')).toBe('@danmanners');
  });
  it('falls back: firstName with no first name — full name', () => {
    expect(resolveLabel('firstName', { firstName: '', lastName: 'Manners' }, 'owner@example.com')).toBe('Manners');
  });
  it('falls back: handle with no handle — full name', () => {
    expect(resolveLabel('handle', { firstName: 'Dan', lastName: 'Manners' }, 'owner@example.com')).toBe('Dan Manners');
  });
  it('falls back to email when everything is missing', () => {
    expect(resolveLabel('fullName', null, 'owner@example.com')).toBe('owner@example.com');
  });
  it('falls back: firstName with no name — email', () => {
    expect(resolveLabel('firstName', null, 'owner@example.com')).toBe('owner@example.com');
  });
});

describe('targetDisplay', () => {
  it('shows the email for email invites', () => {
    expect(targetDisplay({ targetEmail: 'partner@example.com' })).toBe('partner@example.com');
  });
  it('shows the @handle for handle invites', () => {
    expect(targetDisplay({ targetHandle: 'partner' })).toBe('@partner');
  });
});

describe('sharedByLabel', () => {
  it('uses the frozen ownerLabel when present', () => {
    expect(sharedByLabel({ ownerLabel: 'Dan Manners', ownerEmail: 'owner@example.com' })).toBe('Dan Manners');
  });
  it('derives from legacy ownerName + ownerHandle fields', () => {
    expect(sharedByLabel({ ownerLabel: '', ownerEmail: 'owner@example.com', ownerName: 'Dan Manners', ownerHandle: 'danmanners' })).toBe('Dan Manners (@danmanners)');
  });
  it('falls back to the email when label and legacy fields are missing', () => {
    expect(sharedByLabel({ ownerLabel: '', ownerEmail: 'owner@example.com' })).toBe('owner@example.com');
  });
});
