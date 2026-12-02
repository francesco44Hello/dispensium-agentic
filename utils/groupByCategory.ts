import type { GroceryItem } from '../types/grocery';

export interface CategoryGroup {
  category: string;
  items: GroceryItem[];
}

// Groups preserve the order in which each category first appears, as the legacy list did.
// With a saved order, ordered categories come first in that order; the rest follow in first-appearance order.
export function groupByCategory(items: GroceryItem[], order: readonly string[] = []): CategoryGroup[] {
  const groups = new Map<string, GroceryItem[]>();
  for (const item of items) {
    const group = groups.get(item.category) ?? [];
    group.push(item);
    groups.set(item.category, group);
  }
  const rank = (category: string) => {
    const index = order.indexOf(category);
    return index === -1 ? order.length : index;
  };
  // Array.prototype.sort is stable, so unranked categories keep their first-appearance order.
  return [...groups]
    .map(([category, groupItems]) => ({ category, items: groupItems }))
    .sort((a, b) => rank(a.category) - rank(b.category));
}
