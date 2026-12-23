import { describe, it, expect } from 'vitest';
import { isValidEmail, isValidShare, isValidMembership, shareIdFor, sharedByLabel, SHARE_ROLES } from './shares';

const pending = {
  ownerId: 'owner-1',
  ownerEmail: 'owner@example.com',
  targetEmail: 'partner@example.com',
  targetUserId: null,
  role: 'librarian',
  status: 'pending',
  createdAt: '2026-01-01T00:00:00.000Z',
  acceptedAt: null
};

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

describe('isValidShare with owner profile fields', () => {
  it('accepts the pending share without a profile (optional)', () => {
    expect(isValidShare(pending)).toBe(true);
  });
  it('accepts an ownerName + ownerHandle', () => {
    expect(isValidShare({ ...pending, ownerName: 'Dan Manners', ownerHandle: 'danmanners' })).toBe(true);
  });
  it('rejects malformed handle and overlong name', () => {
    expect(isValidShare({ ...pending, ownerHandle: 'not a handle!' })).toBe(false);
    expect(isValidShare({ ...pending, ownerName: 'x'.repeat(101) })).toBe(false);
  });
});

describe('sharedByLabel', () => {
  it('falls back to the email when nothing is set', () => {
    expect(sharedByLabel({ ownerEmail: 'owner@example.com' })).toBe('owner@example.com');
  });
  it('uses the name + handle when present', () => {
    expect(sharedByLabel({ ownerEmail: 'owner@example.com', ownerName: 'Dan Manners', ownerHandle: 'danmanners' })).toBe('Dan Manners (@danmanners)');
  });
  it('uses the name without a handle when there is none', () => {
    expect(sharedByLabel({ ownerEmail: 'owner@example.com', ownerName: 'Dan Manners' })).toBe('Dan Manners');
  });
});
