import { DEFAULT_CATEGORY_ORDER } from '../constants/categories';

const KNOWN: ReadonlySet<string> = new Set(DEFAULT_CATEGORY_ORDER);

// A saved order comes from the database, so only known category keys survive, each once.
export function cleanCategoryOrder(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  for (const value of raw) {
    if (typeof value === 'string' && KNOWN.has(value)) seen.add(value);
  }
  return [...seen];
}

// The full order to show: the saved categories first, then any missing ones in default order.
export function resolveCategoryOrder(saved: readonly string[] | null): string[] {
  const order = cleanCategoryOrder(saved ?? []);
  return [...order, ...DEFAULT_CATEGORY_ORDER.filter((key) => !order.includes(key))];
}

export function moveCategory(order: readonly string[], from: number, to: number): string[] {
  const next = [...order];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length) return next;
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

// Where a dragged row lands: the number of other rows whose middle is above the pointer.
export function dropIndex(pointerY: number, rowMiddles: readonly number[], from: number): number {
  return rowMiddles.filter((middle, index) => index !== from && middle < pointerY).length;
}
