import { describe, it, expect } from 'vitest';
import { buildShopTabs, nextShopTab, resolveShopTab, shopTabForCategory, ALL_TAB, ANY_TAB } from '../utils/shopTabs';
import { groupByShop } from '../utils/groupByShop';
import type { GroceryItem } from '../types/grocery';
import type { Shop } from '../types/shop';

const item = (id: string, category: string, completed = false): GroceryItem => ({
  id,
  name: id,
  category,
  completed,
  createdAt: new Date(0),
  createdBy: 'alice',
});
const conad: Shop = { id: 'conad', name: 'Conad', createdAt: new Date(1) };
const casa: Shop = { id: 'casa', name: 'Casa del Detersivo', createdAt: new Date(2) };
const assignments = { dairy: 'conad', fruits: 'conad', household: 'casa' };

const tabsFor = (items: GroceryItem[]) => buildShopTabs(groupByShop(items, [conad, casa], assignments, []));

describe('buildShopTabs', () => {
  it('lists All, then each shop with items, then Any shop, with items left', () => {
    const tabs = tabsFor([
      item('milk', 'dairy'),
      item('apple', 'fruits', true),
      item('soap', 'household'),
      item('bread', 'bakery'),
    ]);
    expect(tabs.map((t) => [t.key, t.left, t.total])).toEqual([
      [ALL_TAB, 3, 4],
      ['shop:conad', 1, 2],
      ['shop:casa', 1, 1],
      [ANY_TAB, 1, 1],
    ]);
    expect(tabs[1].shop).toEqual(conad);
    expect(tabs[3].shop).toBeNull();
  });

  it('leaves out shops with no items and Any shop when nothing is unassigned', () => {
    expect(tabsFor([item('milk', 'dairy')]).map((t) => t.key)).toEqual([ALL_TAB, 'shop:conad']);
  });

  it('shows a shop as done when every item is ticked', () => {
    const [, conadTab] = tabsFor([item('milk', 'dairy', true)]);
    expect(conadTab.left).toBe(0);
    expect(conadTab.total).toBe(1);
  });

  it('is just All for an empty list', () => {
    expect(tabsFor([]).map((t) => t.key)).toEqual([ALL_TAB]);
  });
});

describe('resolveShopTab', () => {
  const tabs = tabsFor([item('milk', 'dairy'), item('soap', 'household')]);

  it('keeps a remembered tab that still exists', () => {
    expect(resolveShopTab(tabs, 'shop:casa')).toBe('shop:casa');
  });

  it('falls back to All when nothing is remembered or the tab is gone', () => {
    expect(resolveShopTab(tabs, null)).toBe(ALL_TAB);
    expect(resolveShopTab(tabs, 'shop:deleted')).toBe(ALL_TAB);
    expect(resolveShopTab(tabs, ANY_TAB)).toBe(ALL_TAB);
  });
});

describe('nextShopTab', () => {
  const tabs = tabsFor([item('milk', 'dairy'), item('soap', 'household'), item('bread', 'bakery')]);

  it('moves to the next shop in order', () => {
    expect(nextShopTab(tabs, 'shop:conad')?.key).toBe('shop:casa');
    expect(nextShopTab(tabs, 'shop:casa')?.key).toBe(ANY_TAB);
  });

  it('has no next for All or the last tab', () => {
    expect(nextShopTab(tabs, ALL_TAB)).toBeNull();
    expect(nextShopTab(tabs, ANY_TAB)).toBeNull();
  });
});

describe('shopTabForCategory', () => {
  it('finds the tab a new item will land in', () => {
    expect(shopTabForCategory('dairy', assignments, [conad, casa])).toBe('shop:conad');
    expect(shopTabForCategory('bakery', assignments, [conad, casa])).toBe(ANY_TAB);
    expect(shopTabForCategory('dairy', { dairy: 'deleted' }, [conad, casa])).toBe(ANY_TAB);
  });
});
