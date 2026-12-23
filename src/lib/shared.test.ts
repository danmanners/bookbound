import { describe, it, expect } from 'vitest';
import { shareFromDoc } from './shared';

describe('shareFromDoc — legacy shares (pre ownerLabel)', () => {
  const legacy = {
    ownerId: 'owner-1',
    ownerEmail: 'owner@example.com',
    targetEmail: 'partner@example.com',
    targetUserId: null,
    role: 'librarian',
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: null,
    ownerName: 'Dan Manners',
    ownerHandle: 'danmanners'
  };

  it('derives the label from ownerName + ownerHandle', () => {
    const share = shareFromDoc('owner-1__partner_example_com', legacy);
    expect(share).not.toBeNull();
    expect(share?.ownerLabel).toBe('Dan Manners (@danmanners)');
    expect(share?.targetEmail).toBe('partner@example.com');
  });

  it('derives a handle-only label when there is no name', () => {
    const share = shareFromDoc('owner-1__partner_example_com', {
      ...legacy,
      ownerName: null,
      ownerHandle: 'danmanners'
    });
    expect(share?.ownerLabel).toBe('@danmanners');
  });

  it('derives a name-only label when there is no handle', () => {
    const share = shareFromDoc('owner-1__partner_example_com', {
      ...legacy,
      ownerHandle: null
    });
    expect(share?.ownerLabel).toBe('Dan Manners');
  });
});

describe('shareFromDoc — new shares', () => {
  it('parses an email invite', () => {
    const share = shareFromDoc('owner-1__partner_example_com', {
      ownerId: 'owner-1',
      ownerEmail: 'owner@example.com',
      ownerLabel: 'Dan Manners',
      targetEmail: 'partner@example.com',
      targetUserId: null,
      role: 'patron',
      status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z',
      acceptedAt: null
    });
    expect(share?.ownerLabel).toBe('Dan Manners');
    expect(share?.targetEmail).toBe('partner@example.com');
    expect(share?.targetHandle).toBeNull();
  });

  it('parses a handle invite', () => {
    const share = shareFromDoc('owner-1__partner', {
      ownerId: 'owner-1',
      ownerEmail: 'owner@example.com',
      ownerLabel: '@ownerhandle',
      targetHandle: 'partner',
      targetUserId: null,
      role: 'patron',
      status: 'pending',
      createdAt: '2026-01-01T00:00:00.000Z',
      acceptedAt: null
    });
    expect(share?.targetHandle).toBe('partner');
    expect(share?.targetEmail).toBeNull();
  });
});
