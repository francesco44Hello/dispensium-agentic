import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, deleteField, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';

// Runs against the Firestore emulator: `npm run test:rules` (needs Java).
// configuration/itemCategories holds the names a household taught the app: { map: { name: categoryKey } }.
// Any member reads and edits it; values must be one of the 11 category keys; at most 600 names, so the doc stays
// under Firestore's 1 MiB limit even with the longest field names (1,500 bytes).

const HID = 'hh-1';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-dispensium-item-categories',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});

afterAll(async () => {
  await env.cleanup();
});

// alice owns hh-1, carol is a member of hh-1, bob belongs to no household, dave owns hh-2.
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const now = new Date();
    await setDoc(doc(db, 'households', HID), { name: 'My household', ownerUid: 'alice', createdAt: now });
    await setDoc(doc(db, 'households', HID, 'members', 'alice'), { role: 'owner', joinedAt: now });
    await setDoc(doc(db, 'households', HID, 'members', 'carol'), { role: 'member', joinedAt: now });
    await setDoc(doc(db, 'households', HID, 'configuration', 'itemCategories'), { map: { fairy: 'household' } });
    await setDoc(doc(db, 'households', HID, 'groceries', 'g1'), {
      name: 'Fairy',
      category: 'other',
      completed: false,
      createdBy: 'alice',
      createdAt: now,
    });
    await setDoc(doc(db, 'households', 'hh-2'), { name: 'Other', ownerUid: 'dave', createdAt: now });
    await setDoc(doc(db, 'households', 'hh-2', 'members', 'dave'), { role: 'owner', joinedAt: now });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const learned = (uid: string, hid = HID) => doc(as(uid), 'households', hid, 'configuration', 'itemCategories');

describe('configuration/itemCategories', () => {
  it('lets any member read it and remember or forget a name', async () => {
    for (const uid of ['alice', 'carol']) {
      await assertSucceeds(getDoc(learned(uid)));
      await assertSucceeds(setDoc(learned(uid), { map: { [`tahini ${uid}`]: 'pantry' } }, { merge: true }));
      await assertSucceeds(setDoc(learned(uid), { map: { [`tahini ${uid}`]: deleteField() } }, { merge: true }));
    }
  });

  it('lets a member create it when the household has none yet', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'households', HID, 'configuration', 'itemCategories'));
    });
    await assertSucceeds(setDoc(learned('carol'), { map: { scottex: 'household' } }));
  });

  it('denies non-members, signed-out users and other households', async () => {
    await assertFails(getDoc(learned('bob')));
    await assertFails(setDoc(learned('bob'), { map: { fairy: 'snacks' } }, { merge: true }));
    await assertFails(getDoc(doc(anon(), 'households', HID, 'configuration', 'itemCategories')));
    await assertFails(getDoc(learned('dave')));
    await assertFails(setDoc(learned('dave'), { map: { fairy: 'snacks' } }, { merge: true }));
  });

  it('accepts every category key as a value', async () => {
    const categories = ['fruits', 'vegetables', 'dairy', 'meat', 'fish', 'bakery', 'pantry', 'snacks', 'drinks', 'household', 'other'];
    await assertSucceeds(setDoc(learned('alice'), { map: Object.fromEntries(categories.map((c) => [`n-${c}`, c])) }));
  });

  it('rejects an unknown category, a non-string value or a nested map', async () => {
    await assertFails(setDoc(learned('alice'), { map: { fairy: 'gadgets' } }, { merge: true }));
    await assertFails(setDoc(learned('alice'), { map: { fairy: 7 } }, { merge: true }));
    await assertFails(setDoc(learned('alice'), { map: { fairy: { x: 'household' } } }, { merge: true }));
  });

  it('rejects extra fields and a map field that is not a map', async () => {
    await assertFails(setDoc(learned('alice'), { map: { fairy: 'household' }, admin: true }));
    await assertFails(setDoc(learned('alice'), { map: 'household' }));
  });

  it('caps the map at 600 names', async () => {
    const names = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`n${i}`, 'pantry']));
    await assertSucceeds(setDoc(learned('alice'), { map: names(600) }));
    await assertFails(setDoc(learned('alice'), { map: { ...names(600), extra: 'pantry' } }));
  });

  it('cannot be deleted', async () => {
    await assertFails(deleteDoc(learned('alice')));
  });
});

describe('moving an item to another category', () => {
  it('lets a member change an item category', async () => {
    await assertSucceeds(updateDoc(doc(as('carol'), 'households', HID, 'groceries', 'g1'), { category: 'household' }));
  });

  it('denies a non-member', async () => {
    await assertFails(updateDoc(doc(as('bob'), 'households', HID, 'groceries', 'g1'), { category: 'household' }));
  });
});
