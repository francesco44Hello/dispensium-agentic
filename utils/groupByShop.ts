import { groupByCategory, type CategoryGroup } from './groupByCategory';
import type { GroceryItem } from '../types/grocery';
import type { Shop, ShopAssignments } from '../types/shop';

export interface ShopSection {
  // null is "Any shop": categories with no shop, or whose shop was deleted.
  shop: Shop | null;
  count: number;
  groups: CategoryGroup[];
}

// The list split by shop: shops in creation order, Any shop last, empty sections hidden.
// Inside each shop the categories follow the person's own order.
export function groupByShop(
  items: GroceryItem[],
  shops: readonly Shop[],
  assignments: ShopAssignments,
  order: readonly string[],
): ShopSection[] {
  const known = new Set(shops.map((shop) => shop.id));
  const shopOf = (category: string) => {
    const id = assignments[category];
    return id !== undefined && known.has(id) ? id : null;
  };
  const sorted = [...shops].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  const sections: (Shop | null)[] = [...sorted, null];
  return sections
    .map((shop) => {
      const shopItems = items.filter((item) => shopOf(item.category) === (shop?.id ?? null));
      return { shop, count: shopItems.length, groups: groupByCategory(shopItems, order) };
    })
    .filter((section) => section.count > 0);
}
