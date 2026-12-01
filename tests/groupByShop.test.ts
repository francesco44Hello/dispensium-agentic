import { describe, it, expect } from 'vitest';
import { groupByShop } from '../utils/groupByShop';
import { cleanShopAssignments, shopIdFor, sortShops } from '../utils/shopAssignments';
import type { GroceryItem } from '../types/grocery';
import type { Shop } from '../types/shop';

const item = (id: string, category: string): GroceryItem => ({
  id,
  name: id,
  category,
  completed: false,
  createdAt: new Date(0),
  createdBy: 'alice',
});
const shop = (id: string, created: number): Shop => ({ id, name: id.toUpperCase(), createdAt: new Date(created) });

const conad = shop('conad', 1);
const casa = shop('casa', 2);
const summary = (sections: ReturnType<typeof groupByShop>) =>
  sections.map((s) => [s.shop?.id ?? 'any', s.count, s.groups.map((g) => g.category)]);

describe('groupByShop', () => {
  it('puts everything under Any shop when there are no shops', () => {
    expect(summary(groupByShop([item('milk', 'dairy'), item('apple', 'fruits')], [], {}, []))).toEqual([
      ['any', 2, ['dairy', 'fruits']],
    ]);
  });

  it('groups categories under their shop, in creation order, with Any shop last', () => {
    const items = [item('soap', 'household'), item('milk', 'dairy'), item('bread', 'bakery'), item('apple', 'fruits')];
    const sections = groupByShop(items, [casa, conad], { dairy: 'conad', fruits: 'conad', household: 'casa' }, []);
    expect(summary(sections)).toEqual([
      ['conad', 2, ['dairy', 'fruits']],
      ['casa', 1, ['household']],
      ['any', 1, ['bakery']],
    ]);
  });

  it('follows the person’s category order inside each shop', () => {
    const items = [item('milk', 'dairy'), item('apple', 'fruits')];
    const sections = groupByShop(items, [conad], { dairy: 'conad', fruits: 'conad' }, ['fruits', 'dairy']);
    expect(summary(sections)).toEqual([['conad', 2, ['fruits', 'dairy']]]);
  });

  it('hides shops with no items, and Any shop when it is empty', () => {
    const sections = groupByShop([item('milk', 'dairy')], [conad, casa], { dairy: 'conad', household: 'casa' }, []);
    expect(summary(sections)).toEqual([['conad', 1, ['dairy']]]);
  });

  it('treats a category assigned to a deleted shop as Any shop, so no item is lost', () => {
    const sections = groupByShop([item('milk', 'dairy')], [conad], { dairy: 'gone' }, []);
    expect(summary(sections)).toEqual([['any', 1, ['dairy']]]);
  });

  it('counts every item in a shop, completed ones included', () => {
    const done = { ...item('salt', 'pantry'), completed: true };
    const sections = groupByShop([item('oil', 'pantry'), done], [conad], { pantry: 'conad' }, []);
    expect(sections[0].count).toBe(2);
  });

  it('returns nothing for an empty list', () => {
    expect(groupByShop([], [conad], { dairy: 'conad' }, [])).toEqual([]);
  });
});

describe('cleanShopAssignments', () => {
  it('keeps known categories that point at a shop id string', () => {
    expect(cleanShopAssignments({ dairy: 'conad', fruits: 'casa' })).toEqual({ dairy: 'conad', fruits: 'casa' });
  });

  it('drops shop ids longer than 128 characters', () => {
    expect(cleanShopAssignments({ dairy: 'x'.repeat(129), fruits: 'x'.repeat(128) })).toEqual({ fruits: 'x'.repeat(128) });
  });

  it('drops unknown categories, non-string or empty ids, and non-objects', () => {
    expect(cleanShopAssignments({ dairy: 'conad', toys: 'x', fish: 3, meat: '' })).toEqual({ dairy: 'conad' });
    expect(cleanShopAssignments(null)).toEqual({});
    expect(cleanShopAssignments(['dairy'])).toEqual({});
  });
});

describe('shopIdFor', () => {
  it('returns the shop a category is assigned to', () => {
    expect(shopIdFor('dairy', { dairy: 'conad' }, new Set(['conad']))).toBe('conad');
  });

  it('returns null for a category with no assignment, or whose shop no longer exists', () => {
    expect(shopIdFor('dairy', {}, new Set(['conad']))).toBeNull();
    expect(shopIdFor('dairy', { dairy: 'gone' }, new Set(['conad']))).toBeNull();
  });
});

describe('sortShops', () => {
  it('orders shops by creation time without changing the input', () => {
    const shops = [casa, conad];
    expect(sortShops(shops).map((s) => s.id)).toEqual(['conad', 'casa']);
    expect(shops.map((s) => s.id)).toEqual(['casa', 'conad']);
  });
});
