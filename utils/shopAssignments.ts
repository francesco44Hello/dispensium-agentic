import { DEFAULT_CATEGORY_ORDER } from '../constants/categories';
import { isRecord } from './isRecord';
import type { ShopAssignments } from '../types/shop';

const KNOWN: ReadonlySet<string> = new Set(DEFAULT_CATEGORY_ORDER);

// Assignments come from the database, so only known categories pointing at a non-empty id survive.
export function cleanShopAssignments(raw: unknown): ShopAssignments {
  if (!isRecord(raw)) return {};
  const clean: ShopAssignments = {};
  for (const [category, shopId] of Object.entries(raw)) {
    if (KNOWN.has(category) && typeof shopId === 'string' && shopId !== '') clean[category] = shopId;
  }
  return clean;
}
