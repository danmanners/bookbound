/**
 * Firestore rules — sharing boundary (M-share).
 *
 * Runs against the local Firestore emulator via:
 *   bun run test:rules
 *
 * Verified here: the invitation lifecycle (invite → accept → membership),
 * the cross-user read access, and the fact that an owner's revoke cuts
 * access immediately (rules check the share, not a stale membership doc).
 * Every assertion uses the rules only — no client logic is involved.
 */
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, setDoc, getDoc, updateDoc, deleteDoc, query, where, getDocs } from 'firebase/firestore';

const OWNER = { uid: 'owner-uid-1', email: 'owner@example.com' };
const TARGET = { uid: 'target-uid-1', email: 'target@example.com' };
const TARGET_HANDLE = 'partnerhandle';
const THIRD = { uid: 'third-uid-1', email: 'third@example.com' };
const RULES = readFileSync('infra/firebase-rules.firestore', 'utf8');

let testEnv: RulesTestEnvironment;

const ownerCtx = () => testEnv.authenticatedContext(OWNER.uid, { email: OWNER.email });
const targetCtx = () => testEnv.authenticatedContext(TARGET.uid, { email: TARGET.email });
const thirdCtx = () => testEnv.authenticatedContext(THIRD.uid, { email: THIRD.email });

/** Pending share as the owner would create it — email invite. */
const pendingShare = () => ({
  data: {
    ownerId: OWNER.uid,
    ownerEmail: OWNER.email,
    ownerLabel: 'Dan Manners',
    targetEmail: TARGET.email,
    targetUserId: null,
    role: 'librarian',
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: null
  }
});

/** Pending share — handle invite (the owner invites by target's handle). */
const pendingHandleShare = () => ({
  data: {
    ownerId: OWNER.uid,
    ownerEmail: OWNER.email,
    ownerLabel: '@ownerhandle',
    targetHandle: TARGET_HANDLE,
    targetUserId: null,
    role: 'librarian',
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: null
  }
});


beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-bookbound-rules-test',
    firestore: {
      rules: RULES,
      host: '127.0.0.1',
      port: 8095
    }
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

/** Create a pending share as the owner, then accept it as the target. */
async function acceptAndJoin(role: 'librarian' | 'patron') {
  const shareId = 'owner-uid-1__target_example_com';
  const ownerDb = ownerCtx().firestore();
  await assertSucceeds(setDoc(doc(ownerDb, 'shares', shareId), {
    ownerId: OWNER.uid,
    ownerEmail: OWNER.email,
    ownerLabel: 'Dan Manners',
    targetEmail: TARGET.email,
    targetUserId: null,
    role,
    status: 'pending',
    createdAt: '2026-01-01T00:00:00.000Z',
    acceptedAt: null
  }));
  const targetDb = targetCtx().firestore();
  await assertSucceeds(updateDoc(doc(targetDb, 'shares', shareId), {
    status: 'accepted',
    targetUserId: TARGET.uid,
    acceptedAt: '2026-01-01T00:01:00.000Z'
  }));
  await assertSucceeds(setDoc(doc(targetDb, 'users/target-uid-1/memberships', OWNER.uid), {
    ownerId: OWNER.uid,
    role,
    shareId,
    acceptedAt: '2026-01-01T00:01:00.000Z'
  }));
  return shareId;
}

describe('sharing invitation lifecycle', () => {
  it('lets the owner create a pending share', async () => {
    const fs = ownerCtx().firestore();
    const { data } = pendingShare();
    await assertSucceeds(setDoc(doc(fs, 'shares', 's-1'), data));
  });

  it('rejects a create by someone other than the owner (the forged invite)', async () => {
    const fs = targetCtx().firestore();
    const { data } = pendingShare();
    await assertFails(setDoc(doc(fs, 'shares', 's-1'), data));
  });

  it('lets the owner and the target read the share; rejects a third party', async () => {
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 's-1'), pendingShare().data));
    await assertSucceeds(getDoc(doc(ownerDb, 'shares', 's-1')));
    await assertSucceeds(getDoc(doc(targetCtx().firestore(), 'shares', 's-1')));
    await assertFails(getDoc(doc(thirdCtx().firestore(), 'shares', 's-1')));
  });

  it('matches a stored lowercased targetEmail against a mixed-case token email', async () => {
    // Email/password sign-in preserves the typed casing in the token, while
    // the client stores targetEmail lowercased — acceptance must not depend
    // on the casing of the email the target typed at some point.
    const ownerDb = ownerCtx().firestore();
    const mixed = testEnv.authenticatedContext(TARGET.uid, { email: 'Target@Example.Com' });
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 's-mixed'), {
      ...pendingShare().data,
      targetEmail: TARGET.email
    }));
    const q = query(collection(mixed.firestore(), 'shares'), where('targetEmail', '==', TARGET.email));
    await assertSucceeds(getDocs(q));
    await assertSucceeds(updateDoc(doc(mixed.firestore(), 'shares', 's-mixed'), {
      status: 'accepted',
      targetUserId: TARGET.uid,
      acceptedAt: '2026-01-01T00:01:00.000Z'
    }));
  });

  it('lets the target query shares addressed to their email', async () => {
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 's-1'), pendingShare().data));
    const q = query(collection(targetCtx().firestore(), 'shares'), where('targetEmail', '==', TARGET.email));
    await assertSucceeds(getDocs(q));
  });

  it('lets the owner list its own invites by ownerId (the outgoing-invites listener)', async () => {
    // The client runs shares where ownerId == uid as an onSnapshot listener.
    // The rules must allow the list — every result satisfies owner read.
    const shareId = 'owner-uid-1__target_example_com';
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', shareId), pendingShare().data));
    const q = query(collection(ownerDb, 'shares'), where('ownerId', '==', OWNER.uid));
    await assertSucceeds(getDocs(q));
    // … and the query cannot enumerate another owner's invites
    const q2 = query(collection(ownerDb, 'shares'), where('ownerId', '==', 'someone-else'));
    await assertFails(getDocs(q2));
  });

  it('lets only the target flip pending → accepted', async () => {
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 's-1'), pendingShare().data));
    // owner trying to self-accept fails (the share is addressed to someone else)
    await assertFails(updateDoc(doc(ownerCtx().firestore(), 'shares', 's-1'), { status: 'accepted', targetUserId: TARGET.uid, acceptedAt: '2026-01-01T00:01:00.000Z' }));
    // target accepts succeeds
    await assertSucceeds(updateDoc(doc(targetCtx().firestore(), 'shares', 's-1'), { status: 'accepted', targetUserId: TARGET.uid, acceptedAt: '2026-01-01T00:01:00.000Z' }));
  });

  it('pins the other fields on accept — changing the role fails', async () => {
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 's-1'), pendingShare().data));
    // wrong target user id
    await assertFails(updateDoc(doc(targetCtx().firestore(), 'shares', 's-1'), { status: 'accepted', targetUserId: THIRD.uid, acceptedAt: '2026-01-01T00:01:00.000Z' }));
    // changing the role fails
    await assertFails(updateDoc(doc(targetCtx().firestore(), 'shares', 's-1'), { status: 'accepted', targetUserId: TARGET.uid, acceptedAt: '2026-01-01T00:01:00.000Z', role: 'patron' }));
  });

  it('lets the target delete a pending share (declined); not a third party', async () => {
    const fs = ownerCtx().firestore();
    await setDoc(doc(fs, 'shares', 's-1'), pendingShare().data);
    await assertFails(deleteDoc(doc(thirdCtx().firestore(), 'shares', 's-1')));
    await assertSucceeds(deleteDoc(doc(targetCtx().firestore(), 'shares', 's-1')));
  });

  it('lets the owner delete any share (revoked)', async () => {
    const shareId = await acceptAndJoin('librarian');
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(deleteDoc(doc(ownerDb, 'shares', shareId)));
  });

  it('lets the target leave an accepted share (and a third party cannot take it)', async () => {
    const shareId = await acceptAndJoin('librarian');
    const targetDb = targetCtx().firestore();
    const thirdDb = thirdCtx().firestore();
    // the third party cannot delete someone else's grant
    await assertFails(deleteDoc(doc(thirdDb, 'shares', shareId)));
    // the target can leave their own accepted share — access ends on next read
    await assertSucceeds(deleteDoc(doc(targetDb, 'shares', shareId)));
  });
});

describe('membership + shared library access', () => {
  it('creates a membership for an accepted, addressed share', async () => {
    await acceptAndJoin('librarian');
    await assertSucceeds(getDoc(doc(targetCtx().firestore(), 'users/target-uid-1/memberships', OWNER.uid)));
  });

  it('rejects a membership for an owner with no invitation', async () => {
    const fs = targetCtx().firestore();
    await assertFails(setDoc(doc(fs, 'users/target-uid-1/memberships', OWNER.uid), {
      ownerId: OWNER.uid,
      role: 'librarian',
      shareId: 'no-such-share',
      acceptedAt: '2026-01-01T00:01:00.000Z'
    }));
  });

  it('rejects a membership created with a role that differs from the share', async () => {
    const fs = targetCtx().firestore();
    // owner invites as librarian — target creates a patron membership on top
    await assertSucceeds(setDoc(doc(ownerCtx().firestore(), 'shares', 's-1'), pendingShare().data));
    await assertSucceeds(updateDoc(doc(fs, 'shares', 's-1'), { status: 'accepted', targetUserId: TARGET.uid, acceptedAt: '2026-01-01T00:01:00.000Z' }));
    await assertFails(setDoc(doc(fs, 'users/target-uid-1/memberships', OWNER.uid), {
      ownerId: OWNER.uid,
      role: 'patron', // ≠ share's 'librarian'
      shareId: 's-1',
      acceptedAt: '2026-01-01T00:01:00.000Z'
    }));
  });

  it('lets a shared librarian read and write the owner\'s books', async () => {
    await acceptAndJoin('librarian');
    const targetDb = targetCtx().firestore();
    const ownerDb = ownerCtx().firestore();
    // seed a book as the owner
    const book = { id: 'book-1', title: 'Embers and Ink', author: 'A', genre: 'Romance', year: 2020, pages: 200, status: 'read', progress: 1, timesRead: 1, tropes: [], contentWarnings: [], createdAt: '2026-01-01T00:00:00.000Z' };
    await assertSucceeds(setDoc(doc(ownerDb, 'users', OWNER.uid, 'books', 'book-1'), book));
    // read
    await assertSucceeds(getDoc(doc(targetDb, 'users', OWNER.uid, 'books', 'book-1')));
    // write (librarian)
    await assertSucceeds(setDoc(doc(targetDb, 'users', OWNER.uid, 'books', 'book-1'), { ...book, notes: 'checked out by a partner' }));
  });

  it('lets a patron read but not write the owner\'s books', async () => {
    await acceptAndJoin('patron');
    const targetDb = targetCtx().firestore();
    const ownerDb = ownerCtx().firestore();
    const book = { id: 'book-1', title: 'Embers and Ink', author: 'A', genre: 'Romance', year: 2020, pages: 200, status: 'read', progress: 1, timesRead: 1, tropes: [], contentWarnings: [], createdAt: '2026-01-01T00:00:00.000Z' };
    await assertSucceeds(setDoc(doc(ownerDb, 'users', OWNER.uid, 'books', 'book-1'), book));
    await assertSucceeds(getDoc(doc(targetDb, 'users', OWNER.uid, 'books', 'book-1')));
    await assertFails(setDoc(doc(targetDb, 'users', OWNER.uid, 'books', 'book-1'), { ...book, notes: 'forged' }));
  });

  it('cuts access the moment the owner deletes the share (revoke)', async () => {
    const shareId = await acceptAndJoin('patron');
    const targetDb = targetCtx().firestore();
    const ownerDb = ownerCtx().firestore();
    const book = { id: 'book-1', title: 'Embers and Ink', author: 'A', genre: 'Romance', year: 2020, pages: 200, status: 'read', progress: 1, timesRead: 1, tropes: [], contentWarnings: [], createdAt: '2026-01-01T00:00:00.000Z' };
    await assertSucceeds(setDoc(doc(ownerDb, 'users', OWNER.uid, 'books', 'book-1'), book));
    await assertSucceeds(getDoc(doc(targetDb, 'users', OWNER.uid, 'books', 'book-1')));
    // owner revokes
    await assertSucceeds(deleteDoc(doc(ownerDb, 'shares', shareId)));
    // the membership doc still exists in the target's collection — the rules must not
    // grant access through it any more (the share is gone)
    await assertFails(getDoc(doc(targetDb, 'users', OWNER.uid, 'books', 'book-1')));
  });

  it('allows the owner to pre-check a NONEXISTENT share before inviting (the exact client flow)', async () => {
    // The client reads the share doc (getDoc) before writing — for a fresh
    // email there is no doc yet. The read must succeed even though the
    // doc does not exist; a denied pre-check is the reported "missing or
    // insufficient permissions" share-invite failure. The pre-check is
    // scoped to the owner's own id space: the share id is deterministic
    // (`${ownerId}__${slug}`), so another owner's id space must stay sealed.
    const ownerDb = ownerCtx().firestore();
    await assertSucceeds(getDoc(doc(ownerDb, 'shares', 'owner-uid-1__brand_new_email_com')));
    await assertFails(getDoc(doc(ownerDb, 'shares', 'third-uid-1__someone_else_com')));
    await assertFails(getDoc(doc(ownerDb, 'shares', 'does-not-exist')));
  });

  it('keeps private collections sealed to their owner (no sharing by accident)', async () => {
    await acceptAndJoin('librarian');
    // a third party's books are sealed to that third party — never to the shared target
    await assertFails(getDoc(doc(targetCtx().firestore(), 'users', THIRD.uid, 'books', 'book-1')));
    await assertFails(getDoc(doc(targetCtx().firestore(), 'users', OWNER.uid, 'settings', 'app')));
  });
});

/** Creates the target's own settings doc with the given handle (the rules
 * read it to authorize handle invites). */
async function seedTargetSettings(handle: string | null) {
  const targetDb = targetCtx().firestore();
  await setDoc(doc(targetDb, 'users', TARGET.uid, 'settings', 'app'), {
    goalBooksPerMonth: 1,
    goalPagesPerMonth: 500,
    ...(handle
      ? { profile: { firstName: 'Target', handle } }
      : {})
  });
}

describe('handle invites', () => {
  it('lets the owner create a pending handle share', async () => {
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), data));
  });

  it('rejects a handle invite that is also email-addressed', async () => {
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    await assertFails(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), { ...data, targetEmail: 'target@example.com' }));
  });

  it('rejects a handle invite addressed by neither', async () => {
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    const rest = Object.fromEntries(Object.entries(data).filter(([k]) => k !== 'targetHandle'));
    await assertFails(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), rest));
  });

  it('lets the target read, accept, and join a handle invite', async () => {
    await seedTargetSettings(TARGET_HANDLE);
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), data));
    const targetDb = targetCtx().firestore();
    await assertSucceeds(getDoc(doc(targetDb, 'shares', 'owner-uid-1__partnerhandle')));
    await assertSucceeds(updateDoc(doc(targetDb, 'shares', 'owner-uid-1__partnerhandle'), {
      status: 'accepted',
      targetUserId: TARGET.uid,
      acceptedAt: '2026-01-01T00:01:00.000Z'
    }));
    await assertSucceeds(setDoc(doc(targetDb, 'users', TARGET.uid, 'memberships', OWNER.uid), {
      ownerId: OWNER.uid,
      role: 'librarian',
      shareId: 'owner-uid-1__partnerhandle',
      acceptedAt: '2026-01-01T00:01:00.000Z'
    }));
  });

  it('keeps the handle invite sealed to someone without the handle (or the handle)', async () => {
    await seedTargetSettings('someoneelse');
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), data));
    const targetDb = targetCtx().firestore();
    await assertFails(getDoc(doc(targetDb, 'shares', 'owner-uid-1__partnerhandle')));
  });

  it('lets someone without a stored handle read nothing addressed to a handle', async () => {
    // no settings doc for the target at all
    await seedTargetSettings(null);
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), data));
    const targetDb = targetCtx().firestore();
    await assertFails(getDoc(doc(targetDb, 'shares', 'owner-uid-1__partnerhandle')));
  });

  it('lets the owner revoke a handle invite', async () => {
    await seedTargetSettings(TARGET_HANDLE);
    const ownerDb = ownerCtx().firestore();
    const { data } = pendingHandleShare();
    await assertSucceeds(setDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle'), data));
    await assertSucceeds(deleteDoc(doc(ownerDb, 'shares', 'owner-uid-1__partnerhandle')));
  });
});


describe('spice cache — shared, permanent, validated', () => {
  const CACHE_DOC = {
    slug: 'the-poison-daughter',
    title: 'The Poison Daughter',
    author: 'Sheila Masterson',
    spice: 2,
    darkness: 3,
    permalink: 'https://readark.app/product/the-poison-daughter/',
    fetchedAt: '2026-12-23T00:00:00.000Z',
    source: 'readark'
  };

  it('lets a signed-in user read the cache', async () => {
    const db = targetCtx().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'spiceCache', 'the-poison-daughter'), CACHE_DOC);
    });
    await assertSucceeds(getDoc(doc(db, 'spiceCache', 'the-poison-daughter')));
  });

  it('lets a signed-in user cache a valid rating', async () => {
    const db = targetCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'spiceCache', 'the-poison-daughter'), CACHE_DOC));
  });

  it('rejects an unauthenticated read', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'spiceCache', 'the-poison-daughter')));
  });

  it('rejects a doc with an out-of-range spice', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'spiceCache', 'the-poison-daughter'), { ...CACHE_DOC, spice: 9 }));
  });

  it('rejects a doc with the wrong source', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'spiceCache', 'the-poison-daughter'), { ...CACHE_DOC, source: 'evil' }));
  });

  it('rejects overwriting an existing cache entry (append-only)', async () => {
    const db = targetCtx().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'spiceCache', 'the-poison-daughter'), CACHE_DOC);
    });
    await assertFails(setDoc(doc(db, 'spiceCache', 'the-poison-daughter'), { ...CACHE_DOC, spice: 5 }));
  });

  it('rejects deletes', async () => {
    const db = targetCtx().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'spiceCache', 'the-poison-daughter'), CACHE_DOC);
    });
    await assertFails(deleteDoc(doc(db, 'spiceCache', 'the-poison-daughter')));
  });
});

describe('discovery cache — shared, validated, refreshable', () => {
  const DOC = {
    key: 'bestseller:24',
    orderby: 'bestseller',
    perPage: 24,
    fetchedAt: '2026-12-23T00:00:00.000Z',
    source: 'readark',
    books: [{ slug: 'the-poison-daughter', title: 'The Poison Daughter', author: 'Sheila Masterson', spice: 2 }]
  };

  it('lets a signed-in user read the cache', async () => {
    const db = targetCtx().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'discoverCache', 'bestseller:24'), DOC);
    });
    await assertSucceeds(getDoc(doc(db, 'discoverCache', 'bestseller:24')));
  });

  it('lets a signed-in user cache a valid list', async () => {
    const db = targetCtx().firestore();
    await assertSucceeds(setDoc(doc(db, 'discoverCache', 'bestseller:24'), DOC));
  });

  it('rejects an unauthenticated read', async () => {
    const db = testEnv.unauthenticatedContext().firestore();
    await assertFails(getDoc(doc(db, 'discoverCache', 'bestseller:24')));
  });

  it('rejects a doc with a missing key', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'discoverCache', 'bestseller:24'), { ...DOC, key: '' }));
  });

  it('rejects a doc with an unknown orderby', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'discoverCache', 'bestseller:24'), { ...DOC, orderby: 'evil' }));
  });

  it('rejects a doc with an out-of-range perPage', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'discoverCache', 'bestseller:24'), { ...DOC, perPage: 99 }));
  });

  it('rejects a doc with the wrong source', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'discoverCache', 'bestseller:24'), { ...DOC, source: 'evil' }));
  });

  it('rejects a doc with an empty books list', async () => {
    const db = targetCtx().firestore();
    await assertFails(setDoc(doc(db, 'discoverCache', 'bestseller:24'), { ...DOC, books: [] }));
  });

  it('allows refreshing an existing snapshot (overwriting is the point of the cache)', async () => {
    const db = targetCtx().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'discoverCache', 'bestseller:24'), DOC);
    });
    await assertSucceeds(setDoc(doc(db, 'discoverCache', 'bestseller:24'), {
      ...DOC,
      fetchedAt: '2026-12-24T00:00:00.000Z',
      books: [...DOC.books, { slug: 'fourth-wing', title: 'Fourth Wing', author: 'Rebecca Yarros', spice: 3 }]
    }));
  });

  it('rejects deletes', async () => {
    const db = targetCtx().firestore();
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'discoverCache', 'bestseller:24'), DOC);
    });
    await assertFails(deleteDoc(doc(db, 'discoverCache', 'bestseller:24')));
  });
});
