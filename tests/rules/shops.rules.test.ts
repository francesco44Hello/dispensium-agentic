import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { deleteDoc, deleteField, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore';

// Runs against the Firestore emulator: `npm run test:rules` (needs Java).
// Shops are shared by the household: any member reads and edits them. The category → shop assignments
// live in one document so a category can only ever point at one shop.

const HID = 'hh-1';
const OTHER_HID = 'hh-2';
const CATEGORIES = ['fruits', 'vegetables', 'dairy', 'meat', 'fish', 'bakery', 'pantry', 'snacks', 'drinks', 'household', 'other'];

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-dispensium-shops',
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
    await setDoc(doc(db, 'households', HID, 'shops', 'conad'), { name: 'Conad', createdAt: now });
    await setDoc(doc(db, 'households', HID, 'configuration', 'shopAssignments'), { map: { dairy: 'conad' } });
    await setDoc(doc(db, 'households', OTHER_HID), { name: 'Other', ownerUid: 'dave', createdAt: now });
    await setDoc(doc(db, 'households', OTHER_HID, 'members', 'dave'), { role: 'owner', joinedAt: now });
  });
});

const as = (uid: string) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const shop = (name: string) => ({ name, createdAt: new Date() });
const assignments = (uid: string) => doc(as(uid), 'households', HID, 'configuration', 'shopAssignments');

describe('shops', () => {
  it('lets any member read, add, rename and delete a shop', async () => {
    for (const uid of ['alice', 'carol']) {
      const db = as(uid);
      await assertSucceeds(getDocs(collection(db, 'households', HID, 'shops')));
      await assertSucceeds(setDoc(doc(db, 'households', HID, 'shops', `s-${uid}`), shop('Casa del Detersivo')));
      await assertSucceeds(updateDoc(doc(db, 'households', HID, 'shops', `s-${uid}`), { name: 'Lidl' }));
      await assertSucceeds(deleteDoc(doc(db, 'households', HID, 'shops', `s-${uid}`)));
    }
  });

  it('denies non-members, signed-out users and other households', async () => {
    await assertFails(getDocs(collection(as('bob'), 'households', HID, 'shops')));
    await assertFails(setDoc(doc(as('bob'), 'households', HID, 'shops', 'x'), shop('Hack')));
    await assertFails(updateDoc(doc(as('bob'), 'households', HID, 'shops', 'conad'), { name: 'Hack' }));
    await assertFails(deleteDoc(doc(as('bob'), 'households', HID, 'shops', 'conad')));
    await assertFails(getDoc(doc(anon(), 'households', HID, 'shops', 'conad')));
    await assertFails(getDocs(collection(as('dave'), 'households', HID, 'shops')));
    await assertFails(setDoc(doc(as('dave'), 'households', HID, 'shops', 'x'), shop('Hack')));
  });

  it('requires a valid name: 1 to 40 characters, no blocked characters', async () => {
    const db = as('alice');
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'a'), shop('')));
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'a'), shop('a'.repeat(41))));
    await assertSucceeds(setDoc(doc(db, 'households', HID, 'shops', 'a'), shop('a'.repeat(40))));
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'b'), shop('<b>Conad</b>')));
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'b'), { name: 7, createdAt: new Date() }));
    await assertFails(updateDoc(doc(db, 'households', HID, 'shops', 'conad'), { name: '{x}' }));
    await assertFails(updateDoc(doc(db, 'households', HID, 'shops', 'conad'), { name: 'a'.repeat(41) }));
    await assertSucceeds(updateDoc(doc(db, 'households', HID, 'shops', 'conad'), { name: 'a'.repeat(40) }));
  });

  it('rejects extra fields, a missing creation time and changing it later', async () => {
    const db = as('alice');
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'c'), { ...shop('Coop'), owner: 'alice' }));
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'c'), { name: 'Coop' }));
    await assertFails(setDoc(doc(db, 'households', HID, 'shops', 'c'), { name: 'Coop', createdAt: 'today' }));
    await assertFails(updateDoc(doc(db, 'households', HID, 'shops', 'conad'), { createdAt: new Date(0) }));
    await assertFails(updateDoc(doc(db, 'households', HID, 'shops', 'conad'), { note: 'x' }));
  });
});

describe('shop assignments', () => {
  it('lets any member read and change which shop a category belongs to', async () => {
    for (const uid of ['alice', 'carol']) {
      await assertSucceeds(getDoc(assignments(uid)));
      await assertSucceeds(setDoc(assignments(uid), { map: { household: 'conad' } }, { merge: true }));
      await assertSucceeds(setDoc(assignments(uid), { map: { household: deleteField() } }, { merge: true }));
    }
  });

  it('lets a member create the document when the household has none yet', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await deleteDoc(doc(ctx.firestore(), 'households', HID, 'configuration', 'shopAssignments'));
    });
    await assertSucceeds(setDoc(assignments('carol'), { map: { fruits: 'conad' } }));
  });

  it('accepts every known category key and nothing else', async () => {
    const all = Object.fromEntries(CATEGORIES.map((key) => [key, 'conad']));
    await assertSucceeds(setDoc(assignments('alice'), { map: all }));
    await assertFails(setDoc(assignments('alice'), { map: { ...all, toys: 'conad' } }));
    await assertFails(setDoc(assignments('alice'), { map: { '<b>': 'conad' } }, { merge: true }));
  });

  it('rejects extra fields, a non-map value and deleting the document', async () => {
    await assertFails(setDoc(assignments('alice'), { map: {}, extra: 1 }));
    await assertFails(setDoc(assignments('alice'), { map: ['dairy'] }));
    await assertFails(deleteDoc(assignments('alice')));
  });

  it('denies non-members, signed-out users and other households', async () => {
    await assertFails(getDoc(assignments('bob')));
    await assertFails(setDoc(assignments('bob'), { map: { fish: 'conad' } }, { merge: true }));
    await assertFails(setDoc(assignments('dave'), { map: { fish: 'conad' } }, { merge: true }));
    await assertFails(getDoc(doc(anon(), 'households', HID, 'configuration', 'shopAssignments')));
  });

  it('still refuses member edits of the category map and unknown configuration documents', async () => {
    await assertFails(
      setDoc(doc(as('alice'), 'households', HID, 'configuration', 'categoryMap'), { map: { fruits: ['kiwi'] } }),
    );
    await assertFails(setDoc(doc(as('alice'), 'households', HID, 'configuration', 'other'), { map: {} }));
  });
});
