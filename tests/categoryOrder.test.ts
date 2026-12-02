import { describe, it, expect } from 'vitest';
import { cleanCategoryOrder, moveCategory, resolveCategoryOrder, dropIndex } from '../utils/categoryOrder';
import { DEFAULT_CATEGORY_ORDER } from '../constants/categories';

describe('DEFAULT_CATEGORY_ORDER', () => {
  it('lists every grocery category once, with other last', () => {
    expect(DEFAULT_CATEGORY_ORDER).toEqual([
      'fruits', 'vegetables', 'dairy', 'meat', 'fish', 'bakery', 'pantry', 'snacks', 'drinks', 'household', 'other',
    ]);
  });
});

describe('cleanCategoryOrder', () => {
  it('keeps known category keys in the given order', () => {
    expect(cleanCategoryOrder(['dairy', 'fruits'])).toEqual(['dairy', 'fruits']);
  });

  it('drops unknown keys, non-strings and duplicates', () => {
    expect(cleanCategoryOrder(['dairy', '<script>', 7, 'dairy', null, 'fish'])).toEqual(['dairy', 'fish']);
  });

  it('returns an empty order for anything that is not an array', () => {
    expect(cleanCategoryOrder('dairy')).toEqual([]);
    expect(cleanCategoryOrder(undefined)).toEqual([]);
    expect(cleanCategoryOrder({ 0: 'dairy' })).toEqual([]);
  });
});

describe('resolveCategoryOrder', () => {
  it('uses the default order when nothing is saved', () => {
    expect(resolveCategoryOrder(null)).toEqual([...DEFAULT_CATEGORY_ORDER]);
    expect(resolveCategoryOrder([])).toEqual([...DEFAULT_CATEGORY_ORDER]);
  });

  it('appends categories missing from a partial order in default order', () => {
    const order = resolveCategoryOrder(['household', 'dairy']);
    expect(order.slice(0, 3)).toEqual(['household', 'dairy', 'fruits']);
    expect(order).toHaveLength(DEFAULT_CATEGORY_ORDER.length);
    expect(order.at(-1)).toBe('other');
  });
});

describe('moveCategory', () => {
  it('moves a category to a new index without changing the input', () => {
    const before = ['a', 'b', 'c', 'd'];
    expect(moveCategory(before, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
    expect(moveCategory(before, 0, 2)).toEqual(['b', 'c', 'a', 'd']);
    expect(before).toEqual(['a', 'b', 'c', 'd']);
  });

  it('returns the same order when the move is out of range', () => {
    expect(moveCategory(['a', 'b'], 0, -1)).toEqual(['a', 'b']);
    expect(moveCategory(['a', 'b'], 1, 2)).toEqual(['a', 'b']);
  });
});

describe('dropIndex', () => {
  // Row midpoints at y = 25, 75, 125, 175.
  const mids = [25, 75, 125, 175];
  it('counts the rows whose midpoint is above the pointer, skipping the dragged row', () => {
    expect(dropIndex(10, mids, 2)).toBe(0);
    expect(dropIndex(80, mids, 0)).toBe(1);
    expect(dropIndex(130, mids, 0)).toBe(2);
    expect(dropIndex(500, mids, 1)).toBe(3);
  });

  it('keeps the row in place while the pointer stays near it', () => {
    expect(dropIndex(70, mids, 1)).toBe(1);
  });
});
