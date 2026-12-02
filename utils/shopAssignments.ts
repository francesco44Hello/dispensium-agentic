import { DEFAULT_CATEGORY_ORDER } from '../constants/categories';
import { isRecord } from './isRecord';
import type { Shop, ShopAssignments } from '../types/shop';

const KNOWN: ReadonlySet<string> = new Set(DEFAULT_CATEGORY_ORDER);
// Firestore ids are far shorter than this; anything longer is not a shop id we wrote.
const MAX_SHOP_ID_LENGTH = 128;

// Assignments come from the database, so only known categories pointing at a plausible shop id survive.
export function cleanShopAssignments(raw: unknown): ShopAssignments {
  if (!isRecord(raw)) return {};
  const clean: ShopAssignments = {};
  for (const [category, shopId] of Object.entries(raw)) {
    if (
      KNOWN.has(category) &&
      typeof shopId === 'string' &&
      shopId !== '' &&
      shopId.length <= MAX_SHOP_ID_LENGTH
    ) {
      clean[category] = shopId;
    }
  }
  return clean;
}

// The shop a category is bought at, or null for Any shop: unassigned, or pointing at a shop that no longer exists.
export function shopIdFor(category: string, assignments: ShopAssignments, shopIds: ReadonlySet<string>): string | null {
  const id = assignments[category];
  return id !== undefined && shopIds.has(id) ? id : null;
}

// Shops in creation order. Returns a new array.
export function sortShops<T extends Pick<Shop, 'createdAt'>>(shops: readonly T[]): T[] {
  return [...shops].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
}
