import { describe, it, expect, vi } from 'vitest';
import { getCategory, itemKey } from '../utils/categorize';
import { cleanLearnedCategories, MAX_LEARNED_KEY_LENGTH } from '../utils/learnedCategories';
import { defaultCategoryMap } from '../constants/categories';
import type { CategoryMap } from '../types/category';

describe('itemKey', () => {
  it('lowercases, removes accents and collapses spaces', () => {
    expect(itemKey('  Crème   Fraîche ')).toBe('creme fraiche');
    expect(itemKey('FAIRY')).toBe('fairy');
  });
});

describe('getCategory with words the household taught it', () => {
  it('files a learned name in its learned category', () => {
    expect(getCategory('Fairy', defaultCategoryMap, { fairy: 'household' })).toBe('household');
  });

  it('files a longer name that contains a learned phrase', () => {
    expect(getCategory('Fairy limone', defaultCategoryMap, { fairy: 'household' })).toBe('household');
  });

  it('prefers the household choice over a built-in keyword', () => {
    expect(getCategory('latte', defaultCategoryMap, { latte: 'drinks' })).toBe('drinks');
  });

  it('prefers the longest learned phrase', () => {
    const learned = { fairy: 'household', 'fairy cake': 'bakery' };
    expect(getCategory('fairy cake', defaultCategoryMap, learned)).toBe('bakery');
  });

  it('tolerates a typo in a learned word', () => {
    expect(getCategory('nutela', {}, { nutella: 'snacks' })).toBe('snacks');
  });

  it('does not add learned names to the shared word cache', () => {
    // The first call caches the built-in keywords; after that, a learned name must not need a cache write.
    getCategory('warm up', defaultCategoryMap);
    const set = vi.spyOn(Map.prototype, 'set');
    try {
      getCategory('zqx item', defaultCategoryMap, { zqxlearned: 'household' });
      expect(set).not.toHaveBeenCalled();
    } finally {
      set.mockRestore();
    }
  });

  it('behaves as before when nothing was learned', () => {
    expect(getCategory('apple', defaultCategoryMap, {})).toBe('fruits');
    expect(getCategory('unobtainium', defaultCategoryMap)).toBe('other');
  });
});

describe('getCategory with Italian plurals', () => {
  const map: CategoryMap = {
    fruits: ['albicocca', 'pera', 'pesca'],
    vegetables: ['pomodoro'],
    bakery: ['pane'],
    fish: ['pesce'],
  };

  it.each([
    ['pomodori', 'vegetables'],
    ['albicocche', 'fruits'],
    ['pere', 'fruits'],
    ['pani', 'bakery'],
    ['pesche', 'fruits'],
  ])('files %s by its singular keyword', (item, category) => {
    expect(getCategory(item, map)).toBe(category);
  });

  it('never turns pesca (peach) into pesce (fish)', () => {
    expect(getCategory('pesce', map)).toBe('fish');
  });

  it('lets an exact keyword beat a generated plural', () => {
    expect(getCategory('pani', { bakery: ['pane'], pantry: ['pani'] })).toBe('pantry');
  });
});

describe('getCategory with typos', () => {
  it.each([
    ['potate', 'vegetables'],
    ['bananna', 'fruits'],
    ['tomatoe', 'vegetables'],
    ['brocoli', 'vegetables'],
    ['mozarella', 'dairy'],
    ['parmiggiano', 'dairy'],
    ['yougurt', 'dairy'],
    ['spagheti', 'pantry'],
    ['zuchine', 'vegetables'],
    ['carrote', 'vegetables'],
    ['latet', 'dairy'],
    ['detersvo', 'household'],
  ])('files %s as %s', (item, category) => {
    expect(getCategory(item, defaultCategoryMap)).toBe(category);
  });

  it('does not guess words shorter than 5 letters', () => {
    expect(getCategory('pesc', defaultCategoryMap)).toBe('other');
    expect(getCategory('mlik', defaultCategoryMap)).toBe('other');
  });

  it('allows two edits only for words of 8 letters or more', () => {
    expect(getCategory('mozarela', defaultCategoryMap)).toBe('dairy');
    expect(getCategory('bnanna', defaultCategoryMap)).toBe('other');
  });

  it('goes to other when a typo is equally close to two categories', () => {
    expect(getCategory('pescx', defaultCategoryMap)).toBe('other');
    expect(getCategory('polxo', defaultCategoryMap)).toBe('other');
    expect(getCategory('waxer', defaultCategoryMap)).toBe('other');
  });

  it('uses fuzzy matching only when no word matched exactly', () => {
    expect(getCategory('potate latte', defaultCategoryMap)).toBe('dairy');
  });

  // The cross-category pairs that are one or two edits apart in the default list.
  it.each([
    ['mango', 'fruits'], ['manzo', 'meat'],
    ['lampone', 'fruits'], ['zampone', 'meat'],
    ['pesca', 'fruits'], ['pesce', 'fish'], ['pesci', 'fish'], ['pesche', 'fruits'],
    ['peperone', 'vegetables'], ['peperoni', 'vegetables'], ['pepperoni', 'meat'],
    ['stracchino', 'dairy'], ['tacchino', 'meat'],
    ['pollo', 'meat'], ['polpo', 'fish'],
    ['trota', 'fish'], ['torta', 'bakery'],
    ['wafer', 'snacks'], ['water', 'drinks'],
  ])('keeps the exact keyword %s in %s', (item, category) => {
    expect(getCategory(item, defaultCategoryMap)).toBe(category);
  });
});

describe('cleanLearnedCategories', () => {
  it('returns an empty map for anything that is not an object', () => {
    expect(cleanLearnedCategories(null)).toEqual({});
    expect(cleanLearnedCategories('fairy')).toEqual({});
    expect(cleanLearnedCategories(['fairy'])).toEqual({});
  });

  it('drops names that are not in their normalised form', () => {
    const raw = { Fairy: 'household', ' fairy': 'household', 'a<b': 'pantry', fairy: 'household' };
    expect(cleanLearnedCategories(raw)).toEqual({ fairy: 'household' });
  });

  it('keeps names that point at a known category', () => {
    expect(cleanLearnedCategories({ fairy: 'household', tahini: 'pantry' })).toEqual({
      fairy: 'household',
      tahini: 'pantry',
    });
  });

  it('drops unknown categories, non-string values, and empty or overlong names', () => {
    const raw = {
      fairy: 'gadgets',
      tahini: 3,
      '': 'pantry',
      [`${'a'.repeat(MAX_LEARNED_KEY_LENGTH + 1)}`]: 'pantry',
      scottex: 'household',
    };
    expect(cleanLearnedCategories(raw)).toEqual({ scottex: 'household' });
  });
});
