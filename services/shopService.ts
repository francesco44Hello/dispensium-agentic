import { sanitizeInput } from '../utils/sanitizeInput';
import { cleanShopAssignments } from '../utils/shopAssignments';
import { DEFAULT_CATEGORY_ORDER } from '../constants/categories';
import type { Shop, ShopAssignments } from '../types/shop';
import type { Unsubscribe } from '../types/subscription';

export type ShopErrorCode = 'invalid-name' | 'invalid-category' | 'unknown';

export class ShopError extends Error {
  code: ShopErrorCode;

  constructor(code: ShopErrorCode) {
    super(code);
    this.name = 'ShopError';
    this.code = code;
  }
}

// Shops are shared by the household (households/{hid}/shops), as is which shop each category is bought at.
export interface ShopBackend {
  subscribeToShops(householdId: string, listener: (shops: Shop[]) => void): Unsubscribe;
  addShop(householdId: string, name: string): Promise<string>;
  renameShop(householdId: string, id: string, name: string): Promise<void>;
  // Also moves the shop's categories back to Any shop. Items are never touched.
  deleteShop(householdId: string, id: string): Promise<void>;
  // Raw stored map; the service keeps only known categories pointing at a shop id.
  subscribeToShopAssignments(householdId: string, listener: (raw: unknown) => void): Unsubscribe;
  // null moves the category back to Any shop.
  assignCategory(householdId: string, category: string, shopId: string | null): Promise<void>;
}

export const MAX_SHOP_NAME_LENGTH = 40;
const KNOWN: ReadonlySet<string> = new Set(DEFAULT_CATEGORY_ORDER);

function cleanShopName(raw: string): string {
  const name = sanitizeInput(raw).trim();
  if (!name || name.length > MAX_SHOP_NAME_LENGTH) throw new ShopError('invalid-name');
  return name;
}

export function createShopService(backend: ShopBackend) {
  return {
    subscribeToShops(householdId: string, listener: (shops: Shop[]) => void): Unsubscribe {
      return backend.subscribeToShops(householdId, (shops) =>
        listener([...shops].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())),
      );
    },

    async addShop(householdId: string, rawName: string): Promise<string> {
      return backend.addShop(householdId, cleanShopName(rawName));
    },

    async renameShop(householdId: string, id: string, rawName: string): Promise<void> {
      return backend.renameShop(householdId, id, cleanShopName(rawName));
    },

    deleteShop(householdId: string, id: string): Promise<void> {
      return backend.deleteShop(householdId, id);
    },

    subscribeToShopAssignments(householdId: string, listener: (assignments: ShopAssignments) => void): Unsubscribe {
      return backend.subscribeToShopAssignments(householdId, (raw) => listener(cleanShopAssignments(raw)));
    },

    async assignCategory(householdId: string, category: string, shopId: string | null): Promise<void> {
      if (!KNOWN.has(category)) throw new ShopError('invalid-category');
      return backend.assignCategory(householdId, category, shopId);
    },
  };
}

export type ShopService = ReturnType<typeof createShopService>;
