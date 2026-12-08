import { cleanPhotoUrl } from '../../utils/photoUrl';
import { sanitizeInput } from '../../utils/sanitizeInput';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  documentId,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type Firestore,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { getFirebaseApp } from '../firebaseApp';
import { deleteObject, getBytes, getStorage, ref, uploadBytes } from 'firebase/storage';
import { HouseholdError, type HouseholdBackend } from '../householdService';
import { GroceryError, type GroceryBackend } from '../groceryService';
import type { NewRecipe, RecipeBackend, RecipeChanges } from '../recipeService';
import { defaultCategoryMap } from '../../constants/categories';
import { isCategoryMap, isPartialDayMenu } from '../../utils/dataGuards';
import { hasCode } from '../../utils/hasCode';
import { isRecord } from '../../utils/isRecord';
import type { CategoryMap } from '../../types/category';
import type { GroceryItem } from '../../types/grocery';
import type { Recipe } from '../../types/recipe';
import type { MenuBackend } from '../menuService';
import type { PreferenceBackend } from '../preferenceService';
import type { ShopBackend } from '../shopService';
import type { Shop } from '../../types/shop';
import type { DayMenu, MealEntry, MealType } from '../../types/menu';
import type { HouseholdMember, InviteCode } from '../../types/household';
import type { Unsubscribe } from '../../types/subscription';
import type { DataBackend } from './dataBackend';

// Firestore layout: households/{hid}/{members,groceries,shops,configuration}, users/{uid} (activeHouseholdId,
// categoryOrder, listView),
// inviteCodes/{code}.
// Lazily resolved so importing this module on the server is safe.
const db = (): Firestore => getFirestore(getFirebaseApp());
const BATCH_LIMIT = 500;

// Firestore refuses to read an expired invite, so a refused read means the link is no longer valid.
function refusedAsInvalid(err: unknown): never {
  if (hasCode(err) && err.code === 'permission-denied') throw new HouseholdError('invalid-invite');
  throw err;
}

function toDate(value: unknown): Date {
  return typeof value === 'object' && value !== null && 'toDate' in value && typeof value.toDate === 'function'
    ? (value.toDate() as Date)
    : new Date(0);
}

function readCategoryMap(data: DocumentData | undefined): CategoryMap | null {
  const map: unknown = data?.map;
  return isCategoryMap(map) ? map : null;
}

// A stored text field is used only when it is a string. Anything else gets the explicit fallback, never String(value).
function textField(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

function toRecipe(snap: { id: string; data(): DocumentData | undefined }): Recipe {
  const data = snap.data() ?? {};
  return {
    id: snap.id,
    title: textField(data.title, ''),
    time: textField(data.time, ''),
    category: textField(data.category, ''),
    label: textField(data.label, ''),
    ingredients: stringList(data.ingredients),
    steps: stringList(data.steps),
    image: textField(data.image, ''),
    createdAt: toDate(data.createdAt),
    createdBy: textField(data.createdBy, ''),
  };
}

function toGroceryItem(snap: QueryDocumentSnapshot<DocumentData> | { id: string; data(): DocumentData | undefined }): GroceryItem {
  const data = snap.data() ?? {};
  return {
    id: snap.id,
    name: textField(data.name, ''),
    category: textField(data.category, 'other'),
    completed: data.completed === true,
    createdAt: toDate(data.createdAt),
    createdBy: textField(data.createdBy, ''),
  };
}

const sortByJoined = (members: HouseholdMember[]) =>
  [...members].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());

export function createFirestoreDataBackend(): DataBackend {
  const householdBackend: HouseholdBackend = {
    async ensureDefaultHousehold(uid, displayName, photoUrl) {
      const userRef = doc(db(), 'users', uid);
      return runTransaction(db(), async (tx) => {
        const userSnap = await tx.get(userRef);
        const existing = userSnap.data()?.activeHouseholdId;
        if (typeof existing === 'string') {
          // The owner may have removed this person from that household. Only a current member keeps it.
          const membership = await tx.get(doc(db(), 'households', existing, 'members', uid));
          if (membership.exists()) return existing;
        }

        const householdRef = doc(collection(db(), 'households'));
        const createdAt = new Date();
        tx.set(householdRef, { name: 'My household', ownerUid: uid, createdAt });
        tx.set(doc(householdRef, 'members', uid), {
          role: 'owner',
          joinedAt: createdAt,
          displayName,
          ...(photoUrl ? { photoUrl } : {}),
        });
        tx.set(doc(householdRef, 'configuration', 'categoryMap'), { map: defaultCategoryMap });
        tx.set(userRef, { activeHouseholdId: householdRef.id, createdAt }, { merge: true });
        return householdRef.id;
      });
    },

    async createInvite(householdId, createdBy, invite: InviteCode) {
      const memberSnap = await getDoc(doc(db(), 'households', householdId, 'members', createdBy));
      if (!memberSnap.exists()) throw new HouseholdError('not-a-member');
      if (memberSnap.data()?.role !== 'owner') throw new HouseholdError('not-owner');
      // createdAt is the server's clock: the rules accept an invite only when createdAt equals request.time.
      await setDoc(doc(db(), 'inviteCodes', invite.code), {
        householdId,
        createdBy,
        inviterName: invite.inviterName,
        createdAt: serverTimestamp(),
        expiresAt: invite.expiresAt,
      });
      return invite;
    },

    async previewInvite(code, at) {
      const inviteSnap = await getDoc(doc(db(), 'inviteCodes', code)).catch(refusedAsInvalid);
      if (!inviteSnap.exists()) throw new HouseholdError('invalid-invite');
      const data: DocumentData = inviteSnap.data() ?? {};
      if (typeof data.householdId !== 'string' || data.householdId === '') throw new HouseholdError('invalid-invite');
      if (toDate(data.expiresAt).getTime() <= at.getTime()) throw new HouseholdError('expired-invite');
      return { code, inviterName: typeof data.inviterName === 'string' ? data.inviterName : '' };
    },

    async removeMember(householdId, actorUid, targetUid) {
      const actorSnap = await getDoc(doc(db(), 'households', householdId, 'members', actorUid));
      if (actorSnap.data()?.role !== 'owner') throw new HouseholdError('not-owner');
      const targetSnap = await getDoc(doc(db(), 'households', householdId, 'members', targetUid));
      if (!targetSnap.exists()) throw new HouseholdError('not-a-member');
      if (targetSnap.data()?.role === 'owner') throw new HouseholdError('cannot-remove');
      // One batch: the member goes and the removal record is written, so the person cannot rejoin with the link.
      const batch = writeBatch(db());
      batch.delete(doc(db(), 'households', householdId, 'members', targetUid));
      const name: unknown = targetSnap.data()?.displayName;
      batch.set(doc(db(), 'households', householdId, 'removed', targetUid), {
        removedAt: serverTimestamp(),
        displayName: typeof name === 'string' ? sanitizeInput(name) : '',
      });
      await batch.commit();
    },

    async readmitMember(householdId, actorUid, targetUid) {
      const actorSnap = await getDoc(doc(db(), 'households', householdId, 'members', actorUid));
      if (actorSnap.data()?.role !== 'owner') throw new HouseholdError('not-owner');
      // Clearing the record lets the person join with the link again.
      await deleteDoc(doc(db(), 'households', householdId, 'removed', targetUid));
    },

    subscribeToRemovedMembers(householdId, listener): Unsubscribe {
      return onSnapshot(
        collection(db(), 'households', householdId, 'removed'),
        (snap) => {
          listener(
            snap.docs.map((d) => {
              const name: unknown = d.data().displayName;
              return { uid: d.id, displayName: typeof name === 'string' ? name : '' };
            }),
          );
        },
        // Not allowed to read the list (not the owner, or the rules refused it): show no removed members.
        () => listener([]),
      );
    },

    async joinWithCode(uid, code, at, displayName, photoUrl) {
      return runTransaction(db(), async (tx) => {
        const inviteSnap = await tx.get(doc(db(), 'inviteCodes', code)).catch(refusedAsInvalid);
        if (!inviteSnap.exists()) throw new HouseholdError('invalid-invite');

        // A malformed invite must not become a membership path such as households/undefined/members/{uid}.
        const householdId: unknown = inviteSnap.data().householdId;
        if (typeof householdId !== 'string' || householdId === '') throw new HouseholdError('invalid-invite');
        if (toDate(inviteSnap.data().expiresAt).getTime() <= at.getTime()) {
          throw new HouseholdError('expired-invite');
        }

        const removedSnap = await tx.get(doc(db(), 'households', householdId, 'removed', uid));
        if (removedSnap.exists()) throw new HouseholdError('removed');

        const memberRef = doc(db(), 'households', householdId, 'members', uid);
        if ((await tx.get(memberRef)).exists()) throw new HouseholdError('already-member');

        tx.set(memberRef, {
          role: 'member',
          joinedAt: at,
          inviteCode: code,
          displayName,
          ...(photoUrl ? { photoUrl } : {}),
        });
        tx.set(doc(db(), 'users', uid), { activeHouseholdId: householdId }, { merge: true });
        return householdId;
      });
    },

    async saveMemberPhoto(householdId, uid, photoUrl) {
      if (!photoUrl) return;
      await updateDoc(doc(db(), 'households', householdId, 'members', uid), { photoUrl });
    },

    async saveMemberName(householdId, uid, displayName) {
      await updateDoc(doc(db(), 'households', householdId, 'members', uid), { displayName });
    },

    subscribeToActiveHousehold(uid, listener): Unsubscribe {
      return onSnapshot(doc(db(), 'users', uid), (snap) => {
        const id = snap.data()?.activeHouseholdId;
        listener(typeof id === 'string' ? id : null);
      });
    },

    subscribeToMembers(householdId, listener): Unsubscribe {
      return onSnapshot(collection(db(), 'households', householdId, 'members'), (snap) => {
        listener(
          sortByJoined(
            snap.docs.map((d) => {
              const name: unknown = d.data().displayName;
              const photo: unknown = d.data().photoUrl;
              const cleanPhoto = typeof photo === 'string' ? cleanPhotoUrl(photo) : '';
              return {
                uid: d.id,
                role: d.data().role === 'owner' ? 'owner' : 'member',
                joinedAt: toDate(d.data().joinedAt),
                ...(typeof name === 'string' && name !== '' ? { displayName: name } : {}),
                ...(cleanPhoto !== '' ? { photoUrl: cleanPhoto } : {}),
              };
            }),
          ),
        );
      });
    },
  };

  const learnedRef = (householdId: string) => doc(db(), 'households', householdId, 'configuration', 'itemCategories');

  const groceryBackend: GroceryBackend = {
    async getCategoryMap(householdId) {
      const snap = await getDoc(doc(db(), 'households', householdId, 'configuration', 'categoryMap'));
      return readCategoryMap(snap.data());
    },

    async addItem(householdId, item) {
      const ref = await addDoc(collection(db(), 'households', householdId, 'groceries'), {
        ...item,
        completed: false,
        createdAt: new Date(),
      });
      return ref.id;
    },

    async renameItem(householdId, id, name, category) {
      await updateItem(householdId, id, { name, category });
    },

    async setCompleted(householdId, id, completed) {
      await updateItem(householdId, id, { completed });
    },

    async deleteItem(householdId, id) {
      await deleteDoc(doc(db(), 'households', householdId, 'groceries', id));
    },

    async deleteCompleted(householdId) {
      const snap = await getDocs(
        query(collection(db(), 'households', householdId, 'groceries'), where('completed', '==', true)),
      );
      for (let i = 0; i < snap.docs.length; i += BATCH_LIMIT) {
        const batch = writeBatch(db());
        snap.docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    },

    subscribeToGroceries(householdId, listener): Unsubscribe {
      const q = query(collection(db(), 'households', householdId, 'groceries'), orderBy('createdAt', 'asc'));
      return onSnapshot(q, (snap) => listener(snap.docs.map((d) => toGroceryItem(d))));
    },

    subscribeToCategoryMap(householdId, listener): Unsubscribe {
      return onSnapshot(doc(db(), 'households', householdId, 'configuration', 'categoryMap'), (snap) => {
        listener(readCategoryMap(snap.data()) ?? defaultCategoryMap);
      });
    },

    async setCategory(householdId, id, category) {
      await updateItem(householdId, id, { category });
    },

    async getLearnedCategories(householdId) {
      const snap = await getDoc(learnedRef(householdId));
      return snap.data()?.map ?? {};
    },

    subscribeToLearnedCategories(householdId, listener): Unsubscribe {
      return onSnapshot(
        learnedRef(householdId),
        (snap) => listener(snap.data()?.map ?? {}),
        () => listener({}),
      );
    },

    // A merged map field, so two people teaching different names at once never overwrite each other.
    async setLearnedCategory(householdId, name, category) {
      await setDoc(learnedRef(householdId), { map: { [name]: category === null ? deleteField() : category } }, { merge: true });
    },
  };

  async function updateItem(householdId: string, id: string, patch: Partial<GroceryItem> & DocumentData) {
    try {
      await updateDoc(doc(db(), 'households', householdId, 'groceries', id), patch);
    } catch (error) {
      const code = hasCode(error) ? error.code : undefined;
      throw new GroceryError(code === 'not-found' ? 'not-found' : 'unknown');
    }
  }

  const recipeBackend: RecipeBackend = {
    // Photos are read with getBytes, so every view is checked against storage.rules. No download-token links are created.
    async uploadPhoto(householdId, photo) {
      const path = `households/${householdId}/recipes/${crypto.randomUUID()}.webp`;
      await uploadBytes(ref(getStorage(getFirebaseApp()), path), photo, { contentType: photo.type });
      return path;
    },

    async deletePhoto(path) {
      await deleteObject(ref(getStorage(getFirebaseApp()), path));
    },

    async photoUrl(path) {
      const bytes = await getBytes(ref(getStorage(getFirebaseApp()), path));
      return URL.createObjectURL(new Blob([bytes], { type: 'image/webp' }));
    },

    async addRecipe(householdId: string, recipe: NewRecipe): Promise<string> {
      const docRef = await addDoc(collection(db(), 'households', householdId, 'recipes'), {
        ...recipe,
        createdAt: new Date(),
      });
      return docRef.id;
    },

    // Only the recipe fields are sent: the author and the creation date are not in the update, so they stay as they are.
    async updateRecipe(householdId: string, id: string, changes: RecipeChanges): Promise<void> {
      await updateDoc(doc(db(), 'households', householdId, 'recipes', id), { ...changes });
    },

    async deleteRecipe(householdId: string, id: string): Promise<void> {
      await deleteDoc(doc(db(), 'households', householdId, 'recipes', id));
    },

    subscribeToRecipes(householdId, listener): Unsubscribe {
      const q = query(collection(db(), 'households', householdId, 'recipes'), orderBy('createdAt', 'desc'));
      return onSnapshot(
        q,
        (snap) => listener(snap.docs.map((d) => toRecipe(d))),
        (error) => console.error('Could not load recipes:', error),
      );
    },
  };

  // Layout: households/{hid}/menu/{YYYY-MM-DD} holds { lunch: entry, dinner: entry }.
  const menuBackend: MenuBackend = {
    async setMeal(householdId, date, meal: MealType, entry: MealEntry) {
      await setDoc(doc(db(), 'households', householdId, 'menu', date), { [meal]: entry }, { merge: true });
    },

    subscribeToMenu(householdId, dates, listener): Unsubscribe {
      if (dates.length === 0) {
        listener({});
        return () => undefined;
      }
      // 'in' takes at most 30 values, and the screen asks for 14 days.
      const menuQuery = query(collection(db(), 'households', householdId, 'menu'), where(documentId(), 'in', dates));
      return onSnapshot(menuQuery, (snap) => {
        const menu: Record<string, Partial<DayMenu>> = {};
        for (const day of snap.docs) {
          const data: unknown = day.data();
          menu[day.id] = isPartialDayMenu(data) ? data : {};
        }
        listener(menu);
      });
    },
  };

  const preferenceBackend: PreferenceBackend = {
    subscribeToCategoryOrder(uid, listener): Unsubscribe {
      return onSnapshot(
        doc(db(), 'users', uid),
        (snap) => {
          const order: unknown = snap.data()?.categoryOrder;
          listener(Array.isArray(order) ? order.filter((key): key is string => typeof key === 'string') : []);
        },
        // Not allowed to read the preferences (or the rules refused it): fall back to the default order.
        () => listener([]),
      );
    },

    async saveCategoryOrder(uid, order) {
      await setDoc(doc(db(), 'users', uid), { categoryOrder: order }, { merge: true });
    },

    subscribeToListView(uid, listener): Unsubscribe {
      return onSnapshot(
        doc(db(), 'users', uid),
        (snap) => listener(snap.data()?.listView ?? null),
        () => listener(null),
      );
    },

    async saveListView(uid, view) {
      await setDoc(doc(db(), 'users', uid), { listView: view }, { merge: true });
    },
  };

  const assignmentsRef = (householdId: string) => doc(db(), 'households', householdId, 'configuration', 'shopAssignments');

  const shopBackend: ShopBackend = {
    subscribeToShops(householdId, listener): Unsubscribe {
      return onSnapshot(
        collection(db(), 'households', householdId, 'shops'),
        (snap) =>
          listener(
            snap.docs.map(
              (d): Shop => ({ id: d.id, name: textField(d.data().name, ''), createdAt: toDate(d.data().createdAt) }),
            ),
          ),
        () => listener([]),
      );
    },

    async addShop(householdId, name) {
      const ref = await addDoc(collection(db(), 'households', householdId, 'shops'), { name, createdAt: new Date() });
      return ref.id;
    },

    async renameShop(householdId, id, name) {
      await updateDoc(doc(db(), 'households', householdId, 'shops', id), { name });
    },

    // One batch: the shop goes, and its categories go back to Any shop. Items are not touched.
    async deleteShop(householdId, id) {
      const current: unknown = (await getDoc(assignmentsRef(householdId))).data()?.map;
      const cleared = Object.entries(isRecord(current) ? current : {})
        .filter(([, shopId]) => shopId === id)
        .map(([category]) => [category, deleteField()]);
      const batch = writeBatch(db());
      batch.delete(doc(db(), 'households', householdId, 'shops', id));
      if (cleared.length > 0) batch.set(assignmentsRef(householdId), { map: Object.fromEntries(cleared) }, { merge: true });
      await batch.commit();
    },

    subscribeToShopAssignments(householdId, listener): Unsubscribe {
      return onSnapshot(
        assignmentsRef(householdId),
        (snap) => listener(snap.data()?.map ?? {}),
        () => listener({}),
      );
    },

    // A merged map field, so two people moving different categories at once never overwrite each other.
    async assignCategory(householdId, category, shopId) {
      await setDoc(
        assignmentsRef(householdId),
        { map: { [category]: shopId === null ? deleteField() : shopId } },
        { merge: true },
      );
    },
  };

  return {
    households: householdBackend,
    groceries: groceryBackend,
    recipes: recipeBackend,
    menu: menuBackend,
    preferences: preferenceBackend,
    shops: shopBackend,
  };
}
