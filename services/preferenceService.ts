import { cleanCategoryOrder } from '../utils/categoryOrder';
import type { Unsubscribe } from '../types/subscription';
import type { ListView } from '../types/shop';

// Personal list settings, stored on users/{uid}. Only that person can read or write them.
export interface PreferenceBackend {
  subscribeToCategoryOrder(uid: string, listener: (order: string[]) => void): Unsubscribe;
  saveCategoryOrder(uid: string, order: string[]): Promise<void>;
  subscribeToListView(uid: string, listener: (view: unknown) => void): Unsubscribe;
  saveListView(uid: string, view: ListView): Promise<void>;
}

// Anything but 'shop' is the default, By category.
const toListView = (raw: unknown): ListView => (raw === 'shop' ? 'shop' : 'category');

export function createPreferenceService(backend: PreferenceBackend) {
  return {
    // An empty order means "use the default". Stored values are cleaned, so a bad document never breaks the list.
    subscribeToCategoryOrder(uid: string, listener: (order: string[]) => void): Unsubscribe {
      return backend.subscribeToCategoryOrder(uid, (order) => listener(cleanCategoryOrder(order)));
    },

    // Category keys come from the client, so only known keys are written.
    saveCategoryOrder(uid: string, order: readonly string[]): Promise<void> {
      return backend.saveCategoryOrder(uid, cleanCategoryOrder(order));
    },

    resetCategoryOrder(uid: string): Promise<void> {
      return backend.saveCategoryOrder(uid, []);
    },

    subscribeToListView(uid: string, listener: (view: ListView) => void): Unsubscribe {
      return backend.subscribeToListView(uid, (raw) => listener(toListView(raw)));
    },

    saveListView(uid: string, view: ListView): Promise<void> {
      return backend.saveListView(uid, toListView(view));
    },
  };
}

export type PreferenceService = ReturnType<typeof createPreferenceService>;
