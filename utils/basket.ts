import type { ShopSection } from './groupByShop';
import type { GroceryItem } from '../types/grocery';

// Ticked items leave their group and wait "In the basket" at the end of the list until someone clears them.
export function splitBasket(items: readonly GroceryItem[]): { toBuy: GroceryItem[]; basket: GroceryItem[] } {
  return { toBuy: items.filter((item) => !item.completed), basket: items.filter((item) => item.completed) };
}

// The shop sections with only what is still to buy: empty categories and shops drop out, counts are what is left.
export function stillToBuy(sections: readonly ShopSection[]): ShopSection[] {
  return sections
    .map((section) => {
      const groups = section.groups
        .map((group) => ({ ...group, items: group.items.filter((item) => !item.completed) }))
        .filter((group) => group.items.length > 0);
      return { ...section, groups, count: groups.reduce((sum, group) => sum + group.items.length, 0) };
    })
    .filter((section) => section.count > 0);
}
