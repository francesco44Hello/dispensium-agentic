import { sanitizeInput } from '../utils/sanitizeInput';
import { getCategory, itemKey, mergeCategoryMaps } from '../utils/categorize';
import { cleanLearnedCategories, MAX_LEARNED_KEY_LENGTH, MAX_LEARNED_NAMES } from '../utils/learnedCategories';
import { DEFAULT_CATEGORY_ORDER, defaultCategoryMap } from '../constants/categories';
import type { CategoryMap, LearnedCategories } from '../types/category';
import type { GroceryItem } from '../types/grocery';
import type { Unsubscribe } from '../types/subscription';

export type GroceryErrorCode = 'invalid-name' | 'invalid-category' | 'not-found' | 'unknown';

export class GroceryError extends Error {
  code: GroceryErrorCode;

  constructor(code: GroceryErrorCode) {
    super(code);
    this.name = 'GroceryError';
    this.code = code;
  }
}

interface NewGroceryItem {
  name: string;
  category: string;
  createdBy: string;
}

export interface GroceryBackend {
  getCategoryMap(householdId: string): Promise<CategoryMap | null>;
  addItem(householdId: string, item: NewGroceryItem): Promise<string>;
  renameItem(householdId: string, id: string, name: string, category: string): Promise<void>;
  setCompleted(householdId: string, id: string, completed: boolean): Promise<void>;
  deleteItem(householdId: string, id: string): Promise<void>;
  deleteCompleted(householdId: string): Promise<void>;
  subscribeToGroceries(householdId: string, listener: (items: GroceryItem[]) => void): Unsubscribe;
  subscribeToCategoryMap(householdId: string, listener: (map: CategoryMap) => void): Unsubscribe;
  setCategory(householdId: string, id: string, category: string): Promise<void>;
  // Names the household taught the app (configuration/itemCategories). Raw: the service cleans what it reads.
  getLearnedCategories(householdId: string): Promise<unknown>;
  subscribeToLearnedCategories(householdId: string, listener: (raw: unknown) => void): Unsubscribe;
  // null forgets the name.
  setLearnedCategory(householdId: string, name: string, category: string | null): Promise<void>;
}

// What moveItem changed, so undoMove can put it back.
export interface MoveUndo {
  items: { id: string; category: string }[];
  // The remembered name this move wrote (null when nothing was remembered), and its category before.
  key: string | null;
  previous: string | null;
}

const KNOWN_CATEGORIES: ReadonlySet<string> = new Set(DEFAULT_CATEGORY_ORDER);

const MAX_NAME_LENGTH = 100;

// Firestore reserves field names like __name__; a remembered name must never match one.
const RESERVED_FIELD_NAME = /^__.*__$/;

// sanitizeInput strips blocked characters but does not trim, so both steps are needed.
function cleanText(raw: string): string {
  return sanitizeInput(raw).trim();
}

function cleanName(raw: string): string {
  const name = cleanText(raw);
  if (!name || name.length > MAX_NAME_LENGTH) throw new GroceryError('invalid-name');
  return name;
}

export function createGroceryService(backend: GroceryBackend) {
  async function categoryFor(householdId: string, name: string): Promise<string> {
    const [stored, learned] = await Promise.all([
      backend.getCategoryMap(householdId),
      backend.getLearnedCategories(householdId),
    ]);
    return getCategory(name, mergeCategoryMaps(defaultCategoryMap, stored), cleanLearnedCategories(learned));
  }

  return {
    async addItem(householdId: string, uid: string, rawName: string): Promise<string> {
      const name = cleanName(rawName);
      const category = await categoryFor(householdId, name);
      return backend.addItem(householdId, { name, category, createdBy: uid });
    },

    async renameItem(householdId: string, id: string, rawName: string): Promise<void> {
      const name = cleanName(rawName);
      const category = await categoryFor(householdId, name);
      return backend.renameItem(householdId, id, name, category);
    },

    setCompleted(householdId: string, id: string, completed: boolean): Promise<void> {
      return backend.setCompleted(householdId, id, completed);
    },

    deleteItem(householdId: string, id: string): Promise<void> {
      return backend.deleteItem(householdId, id);
    },

    clearCompleted(householdId: string): Promise<void> {
      return backend.deleteCompleted(householdId);
    },

    subscribeToGroceries(householdId: string, listener: (items: GroceryItem[]) => void): Unsubscribe {
      return backend.subscribeToGroceries(householdId, listener);
    },

    subscribeToCategoryMap(householdId: string, listener: (map: CategoryMap) => void): Unsubscribe {
      return backend.subscribeToCategoryMap(householdId, listener);
    },

    subscribeToLearnedCategories(householdId: string, listener: (learned: LearnedCategories) => void): Unsubscribe {
      return backend.subscribeToLearnedCategories(householdId, (raw) => listener(cleanLearnedCategories(raw)));
    },

    // Moves the item. With remember on, the household learns its name, and other unticked items with the
    // same name move too. A name over 60 characters, a reserved (__name__) name, or a new name once 600 are
    // remembered, only moves. The learned name is written first, so a failed write moves nothing.
    async moveItem(
      householdId: string,
      item: GroceryItem,
      category: string,
      remember: boolean,
      items: GroceryItem[],
      learned: LearnedCategories,
    ): Promise<MoveUndo> {
      if (!KNOWN_CATEGORIES.has(category)) throw new GroceryError('invalid-category');
      const key = itemKey(cleanText(item.name));
      const canRemember =
        remember &&
        key.length > 0 &&
        key.length <= MAX_LEARNED_KEY_LENGTH &&
        !RESERVED_FIELD_NAME.test(key) &&
        (Object.hasOwn(learned, key) || Object.keys(learned).length < MAX_LEARNED_NAMES);
      // The tapped item always moves, even when it is not in items.
      const targets = canRemember
        ? [item, ...items.filter((other) => other.id !== item.id && !other.completed && itemKey(other.name) === key)]
        : [item];
      const moved = targets.filter((target) => target.category !== category);
      if (canRemember) await backend.setLearnedCategory(householdId, key, category);
      await Promise.all(moved.map((target) => backend.setCategory(householdId, target.id, category)));
      return {
        items: moved.map((target) => ({ id: target.id, category: target.category })),
        key: canRemember ? key : null,
        previous: canRemember && Object.hasOwn(learned, key) ? (learned[key] ?? null) : null,
      };
    },

    async undoMove(householdId: string, undo: MoveUndo): Promise<void> {
      await Promise.all(undo.items.map((moved) => backend.setCategory(householdId, moved.id, moved.category)));
      if (undo.key !== null) await backend.setLearnedCategory(householdId, undo.key, undo.previous);
    },
  };
}

export type GroceryService = ReturnType<typeof createGroceryService>;
