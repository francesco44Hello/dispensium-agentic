import { DEFAULT_CATEGORY_ORDER } from '../constants/categories';
import type { LearnedCategories } from '../types/category';
import { isRecord } from './isRecord';

// Item names are up to 100 characters, but a remembered name is capped lower to keep the shared map small.
export const MAX_LEARNED_KEY_LENGTH = 60;
// Matches the cap in firestore.rules.
export const MAX_LEARNED_NAMES = 2000;

const KNOWN: ReadonlySet<string> = new Set(DEFAULT_CATEGORY_ORDER);

// The stored map is shared by the household, so anything unexpected in it is dropped, never trusted.
export function cleanLearnedCategories(raw: unknown): LearnedCategories {
  if (!isRecord(raw) || Array.isArray(raw)) return {};
  const clean: LearnedCategories = {};
  for (const [name, category] of Object.entries(raw)) {
    if (!name || name.length > MAX_LEARNED_KEY_LENGTH) continue;
    if (typeof category !== 'string' || !KNOWN.has(category)) continue;
    clean[name] = category;
  }
  return clean;
}
