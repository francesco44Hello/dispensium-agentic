import { cleanCategoryOrder } from '../utils/categoryOrder';
import type { Unsubscribe } from '../types/subscription';

// Personal list settings, stored on users/{uid}. Only that person can read or write them.
export interface PreferenceBackend {
  subscribeToCategoryOrder(uid: string, listener: (order: string[]) => void): Unsubscribe;
  saveCategoryOrder(uid: string, order: string[]): Promise<void>;
}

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
  };
}

export type PreferenceService = ReturnType<typeof createPreferenceService>;
