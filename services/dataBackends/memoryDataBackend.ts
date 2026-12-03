import { HouseholdError, type HouseholdBackend } from '../householdService';
import { GroceryError, type GroceryBackend } from '../groceryService';
import { RecipeError, type RecipeBackend } from '../recipeService';
import type { MenuBackend } from '../menuService';
import type { PreferenceBackend } from '../preferenceService';
import type { ShopBackend } from '../shopService';
import type { ListView, Shop, ShopAssignments } from '../../types/shop';
import type { DayMenu, MealEntry, MealType } from '../../types/menu';
import type { Recipe } from '../../types/recipe';
import type { DataBackend } from './dataBackend';
import { defaultCategoryMap } from '../../constants/categories';
import type { CategoryMap } from '../../types/category';
import type { Household, HouseholdMember, InviteCode } from '../../types/household';
import type { GroceryItem } from '../../types/grocery';
import type { Unsubscribe } from '../../types/subscription';

interface HouseholdRecord {
  household: Household;
  members: Map<string, HouseholdMember>;
}

interface Subscription {
  run: () => void;
}

// In-memory implementation of both backends, used in mock mode and in service tests.
// Every mutation re-runs all subscriptions; listeners fire only when their value changes.
export function createMemoryDataBackend(options: { now?: () => Date } = {}): DataBackend {
  const now = options.now ?? (() => new Date());
  let sequence = 0;
  const nextId = (prefix: string) => `${prefix}-${++sequence}`;

  const households = new Map<string, HouseholdRecord>();
  const activeByUser = new Map<string, string>();
  // Members the owner removed, by household. They cannot rejoin with the link.
  // Maps each household to the members it removed, with their names. Cleared when the owner adds someone back.
  const removedFrom = new Map<string, Map<string, string>>();
  const invites = new Map<string, InviteCode>();
  const categoryMaps = new Map<string, CategoryMap>();
  const groceries = new Map<string, Map<string, GroceryItem>>();
  const recipes = new Map<string, Map<string, Recipe>>();
  const photos = new Map<string, Blob>();
  const menus = new Map<string, Map<string, Partial<DayMenu>>>();
  const categoryOrders = new Map<string, string[]>();
  const listViews = new Map<string, ListView>();
  const shops = new Map<string, Map<string, Shop>>();
  const shopAssignments = new Map<string, ShopAssignments>();
  const learnedCategories = new Map<string, Record<string, string>>();
  const subscriptions = new Set<Subscription>();

  const notifyAll = () => subscriptions.forEach((sub) => sub.run());

  function subscribe<T>(compute: () => T, listener: (value: T) => void): Unsubscribe {
    let last: string | undefined;
    const sub: Subscription = {
      run: () => {
        const next = compute();
        const key = JSON.stringify(next);
        if (key === last) return;
        last = key;
        listener(next);
      },
    };
    subscriptions.add(sub);
    sub.run();
    return () => {
      subscriptions.delete(sub);
    };
  }

  const bucketFor = (householdId: string) => {
    let bucket = groceries.get(householdId);
    if (!bucket) {
      bucket = new Map();
      groceries.set(householdId, bucket);
    }
    return bucket;
  };

  const requireItem = (householdId: string, id: string): GroceryItem => {
    const item = bucketFor(householdId).get(id);
    if (!item) throw new GroceryError('not-found');
    return item;
  };

  const householdBackend: HouseholdBackend = {
    async ensureDefaultHousehold(uid, displayName, photoUrl) {
      const existing = activeByUser.get(uid);
      if (existing) return existing;

      const id = nextId('hh');
      const createdAt = now();
      households.set(id, {
        household: { id, name: 'My household', ownerUid: uid, createdAt },
        members: new Map([[uid, { uid, role: 'owner', joinedAt: createdAt, displayName, ...(photoUrl ? { photoUrl } : {}) }]]),
      });
      categoryMaps.set(id, defaultCategoryMap);
      activeByUser.set(uid, id);
      notifyAll();
      return id;
    },

    async createInvite(householdId, createdBy, invite) {
      const member = households.get(householdId)?.members.get(createdBy);
      if (!member) throw new HouseholdError('not-a-member');
      if (member.role !== 'owner') throw new HouseholdError('not-owner');
      invites.set(invite.code, invite);
      return invite;
    },

    async previewInvite(code, at) {
      const invite = invites.get(code);
      if (!invite) throw new HouseholdError('invalid-invite');
      if (invite.expiresAt.getTime() <= at.getTime()) throw new HouseholdError('expired-invite');
      return { code, inviterName: invite.inviterName };
    },

    async removeMember(householdId, actorUid, targetUid) {
      const record = households.get(householdId);
      if (!record || record.members.get(actorUid)?.role !== 'owner') throw new HouseholdError('not-owner');
      const target = record.members.get(targetUid);
      if (!target) throw new HouseholdError('not-a-member');
      if (target.role === 'owner') throw new HouseholdError('cannot-remove');
      record.members.delete(targetUid);
      const removed = removedFrom.get(householdId) ?? new Map<string, string>();
      removed.set(targetUid, target.displayName ?? '');
      removedFrom.set(householdId, removed);
      // The removed person gets a household of their own the next time they load the app.
      if (activeByUser.get(targetUid) === householdId) activeByUser.delete(targetUid);
      notifyAll();
    },

    async readmitMember(householdId, actorUid, targetUid) {
      const record = households.get(householdId);
      if (!record || record.members.get(actorUid)?.role !== 'owner') throw new HouseholdError('not-owner');
      removedFrom.get(householdId)?.delete(targetUid);
      notifyAll();
    },

    subscribeToRemovedMembers(householdId, listener) {
      return subscribe(
        () => [...(removedFrom.get(householdId) ?? [])].map(([uid, displayName]) => ({ uid, displayName })),
        listener,
      );
    },

    async joinWithCode(uid, code, at, displayName, photoUrl) {
      const invite = invites.get(code);
      if (!invite) throw new HouseholdError('invalid-invite');
      if (invite.expiresAt.getTime() <= at.getTime()) throw new HouseholdError('expired-invite');

      const record = households.get(invite.householdId);
      if (!record) throw new HouseholdError('invalid-invite');
      if (removedFrom.get(invite.householdId)?.has(uid)) throw new HouseholdError('removed');
      if (record.members.has(uid)) throw new HouseholdError('already-member');

      record.members.set(uid, { uid, role: 'member', joinedAt: at, displayName, ...(photoUrl ? { photoUrl } : {}) });
      activeByUser.set(uid, invite.householdId);
      notifyAll();
      return invite.householdId;
    },

    async saveMemberPhoto(householdId, uid, photoUrl) {
      const member = households.get(householdId)?.members.get(uid);
      if (!member) throw new HouseholdError('not-a-member');
      if (photoUrl) member.photoUrl = photoUrl;
      notifyAll();
    },

    async saveMemberName(householdId, uid, displayName) {
      const member = households.get(householdId)?.members.get(uid);
      if (!member) throw new HouseholdError('not-a-member');
      member.displayName = displayName;
      notifyAll();
    },

    subscribeToActiveHousehold(uid, listener) {
      return subscribe(() => activeByUser.get(uid) ?? null, listener);
    },

    subscribeToMembers(householdId, listener) {
      return subscribe(() => {
        const members = households.get(householdId)?.members.values();
        return members ? [...members].sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime()) : [];
      }, listener);
    },
  };

  const groceryBackend: GroceryBackend = {
    async getCategoryMap(householdId) {
      return categoryMaps.get(householdId) ?? null;
    },

    async addItem(householdId, item) {
      const id = nextId('gi');
      bucketFor(householdId).set(id, { id, ...item, completed: false, createdAt: now() });
      notifyAll();
      return id;
    },

    async renameItem(householdId, id, name, category) {
      const item = requireItem(householdId, id);
      bucketFor(householdId).set(id, { ...item, name, category });
      notifyAll();
    },

    async setCompleted(householdId, id, completed) {
      const item = requireItem(householdId, id);
      bucketFor(householdId).set(id, { ...item, completed });
      notifyAll();
    },

    async deleteItem(householdId, id) {
      requireItem(householdId, id);
      bucketFor(householdId).delete(id);
      notifyAll();
    },

    async deleteCompleted(householdId) {
      const bucket = bucketFor(householdId);
      for (const item of [...bucket.values()]) {
        if (item.completed) bucket.delete(item.id);
      }
      notifyAll();
    },

    subscribeToGroceries(householdId, listener) {
      return subscribe(
        () => [...bucketFor(householdId).values()].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()),
        listener,
      );
    },

    subscribeToCategoryMap(householdId, listener) {
      return subscribe(() => categoryMaps.get(householdId) ?? defaultCategoryMap, listener);
    },

    async setCategory(householdId, id, category) {
      const item = requireItem(householdId, id);
      bucketFor(householdId).set(id, { ...item, category });
      notifyAll();
    },

    async getLearnedCategories(householdId) {
      return { ...(learnedCategories.get(householdId) ?? {}) };
    },

    subscribeToLearnedCategories(householdId, listener) {
      return subscribe(() => ({ ...(learnedCategories.get(householdId) ?? {}) }), listener);
    },

    async setLearnedCategory(householdId, name, category) {
      const next = { ...(learnedCategories.get(householdId) ?? {}) };
      if (category === null) delete next[name];
      else next[name] = category;
      learnedCategories.set(householdId, next);
      notifyAll();
    },
  };

  const recipeBackend: RecipeBackend = {
    // In mock mode photos stay in memory, and display URLs are object URLs, so nothing is sent anywhere.
    async uploadPhoto(householdId, photo) {
      const path = `households/${householdId}/recipes/${nextId('ph')}.webp`;
      photos.set(path, photo);
      return path;
    },

    async deletePhoto(path) {
      photos.delete(path);
    },

    async photoUrl(path) {
      const photo = photos.get(path);
      if (!photo) throw new RecipeError('invalid-photo');
      return URL.createObjectURL(photo);
    },

    async addRecipe(householdId, recipe) {
      const id = nextId('rc');
      let bucket = recipes.get(householdId);
      if (!bucket) {
        bucket = new Map();
        recipes.set(householdId, bucket);
      }
      bucket.set(id, { id, ...recipe, createdAt: now() });
      notifyAll();
      return id;
    },

    async updateRecipe(householdId, id, changes) {
      const bucket = recipes.get(householdId);
      const current = bucket?.get(id);
      if (!bucket || !current) throw new Error('Recipe not found');
      // Keeps the author and the creation date, which the edit cannot change.
      bucket.set(id, { ...current, ...changes });
      notifyAll();
    },

    async deleteRecipe(householdId, id) {
      recipes.get(householdId)?.delete(id);
      notifyAll();
    },

    subscribeToRecipes(householdId, listener) {
      return subscribe(
        // Insertion order is chronological, so reversing gives newest first even when timestamps tie.
        () => [...(recipes.get(householdId)?.values() ?? [])].reverse(),
        listener,
      );
    },
  };

  const menuBackend: MenuBackend = {
    async setMeal(householdId, date, meal: MealType, entry: MealEntry) {
      let days = menus.get(householdId);
      if (!days) {
        days = new Map();
        menus.set(householdId, days);
      }
      days.set(date, { ...days.get(date), [meal]: entry });
      notifyAll();
    },

    subscribeToMenu(householdId, dates, listener) {
      return subscribe(() => {
        const days = menus.get(householdId);
        const picked: Record<string, Partial<DayMenu>> = {};
        for (const date of dates) {
          const day = days?.get(date);
          if (day) picked[date] = day;
        }
        return picked;
      }, listener);
    },
  };

  const preferenceBackend: PreferenceBackend = {
    subscribeToCategoryOrder(uid, listener) {
      return subscribe(() => [...(categoryOrders.get(uid) ?? [])], listener);
    },

    async saveCategoryOrder(uid, order) {
      categoryOrders.set(uid, [...order]);
      notifyAll();
    },

    subscribeToListView(uid, listener) {
      return subscribe(() => listViews.get(uid) ?? null, listener);
    },

    async saveListView(uid, view) {
      listViews.set(uid, view);
      notifyAll();
    },
  };

  const shopsOf = (householdId: string) => {
    const existing = shops.get(householdId);
    if (existing) return existing;
    const created = new Map<string, Shop>();
    shops.set(householdId, created);
    return created;
  };

  const shopBackend: ShopBackend = {
    subscribeToShops(householdId, listener) {
      return subscribe(() => [...shopsOf(householdId).values()], listener);
    },

    async addShop(householdId, name) {
      const id = nextId('shop');
      shopsOf(householdId).set(id, { id, name, createdAt: now() });
      notifyAll();
      return id;
    },

    async renameShop(householdId, id, name) {
      const shop = shopsOf(householdId).get(id);
      if (shop) shopsOf(householdId).set(id, { ...shop, name });
      notifyAll();
    },

    async deleteShop(householdId, id) {
      shopsOf(householdId).delete(id);
      const current = shopAssignments.get(householdId) ?? {};
      shopAssignments.set(householdId, Object.fromEntries(Object.entries(current).filter(([, shopId]) => shopId !== id)));
      notifyAll();
    },

    subscribeToShopAssignments(householdId, listener) {
      return subscribe(() => ({ ...(shopAssignments.get(householdId) ?? {}) }), listener);
    },

    async assignCategory(householdId, category, shopId) {
      const next = { ...(shopAssignments.get(householdId) ?? {}) };
      if (shopId === null) delete next[category];
      else next[category] = shopId;
      shopAssignments.set(householdId, next);
      notifyAll();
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
