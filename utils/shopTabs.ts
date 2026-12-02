import { shopIdFor } from './shopAssignments';
import type { ShopSection } from './groupByShop';
import type { Shop, ShopAssignments } from '../types/shop';

// Tab keys never collide with shop ids: shops are prefixed, All and Any shop are fixed words.
export const ALL_TAB = 'all';
export const ANY_TAB = 'any';
export const shopTabKey = (id: string) => `shop:${id}`;

export interface ShopTab {
  key: string;
  // null for All and Any shop.
  shop: Shop | null;
  left: number;
  total: number;
  sections: ShopSection[];
}

const leftIn = (sections: ShopSection[]) =>
  sections.reduce((sum, section) => sum + section.groups.reduce((n, g) => n + g.items.filter((i) => !i.completed).length, 0), 0);
const totalIn = (sections: ShopSection[]) => sections.reduce((sum, section) => sum + section.count, 0);

// One chip per shop that has items (groupByShop already hides empty shops and puts Any shop last), after All.
export function buildShopTabs(sections: ShopSection[]): ShopTab[] {
  const all: ShopTab = { key: ALL_TAB, shop: null, left: leftIn(sections), total: totalIn(sections), sections };
  return [
    all,
    ...sections.map((section) => ({
      key: section.shop ? shopTabKey(section.shop.id) : ANY_TAB,
      shop: section.shop,
      left: leftIn([section]),
      total: section.count,
      sections: [section],
    })),
  ];
}

// The remembered chip, or All when nothing is remembered or that chip is gone.
export function resolveShopTab(tabs: readonly ShopTab[], saved: string | null): string {
  return saved !== null && tabs.some((tab) => tab.key === saved) ? saved : ALL_TAB;
}

// The chip after this one, for the "Next" link. None after All or after the last chip.
export function nextShopTab(tabs: readonly ShopTab[], key: string): ShopTab | null {
  if (key === ALL_TAB) return null;
  const index = tabs.findIndex((tab) => tab.key === key);
  return index === -1 ? null : (tabs[index + 1] ?? null);
}

// Which chip an item of this category belongs to.
export function shopTabForCategory(category: string, assignments: ShopAssignments, shops: readonly Shop[]): string {
  const id = shopIdFor(category, assignments, new Set(shops.map((shop) => shop.id)));
  return id === null ? ANY_TAB : shopTabKey(id);
}
