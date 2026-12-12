import { describe, it, expect } from 'vitest';
import { splitBasket, stillToBuy } from '../utils/basket';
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

describe('splitBasket', () => {
  it('keeps unticked items to buy and puts ticked ones in the basket, each in list order', () => {
    const items = [item('milk', 'dairy', true), item('apple', 'fruits'), item('pear', 'fruits', true), item('rice', 'pantry')];
    const { toBuy, basket } = splitBasket(items);
    expect(toBuy.map((i) => i.id)).toEqual(['apple', 'rice']);
    expect(basket.map((i) => i.id)).toEqual(['milk', 'pear']);
  });

  it('has an empty basket when nothing is ticked', () => {
    expect(splitBasket([item('apple', 'fruits')]).basket).toEqual([]);
  });
});

describe('stillToBuy', () => {
  const sections = () =>
    groupByShop(
      [item('milk', 'dairy', true), item('yogurt', 'dairy'), item('apple', 'fruits', true), item('soap', 'household')],
      [conad],
      { dairy: 'conad', fruits: 'conad' },
      [],
    );

  it('drops ticked items and categories with nothing left, and counts only what is left', () => {
    const [shop] = stillToBuy(sections());
    expect(shop.shop?.id).toBe('conad');
    expect(shop.count).toBe(1);
    expect(shop.groups.map((g) => [g.category, g.items.map((i) => i.id)])).toEqual([['dairy', ['yogurt']]]);
  });

  it('drops a shop whose items are all ticked', () => {
    const all = groupByShop([item('apple', 'fruits', true), item('soap', 'household')], [conad], { fruits: 'conad' }, []);
    expect(stillToBuy(all).map((s) => s.shop?.id ?? 'any')).toEqual(['any']);
  });
});
