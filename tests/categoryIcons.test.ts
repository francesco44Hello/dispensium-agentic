import { describe, it, expect } from 'vitest';
import { CATEGORY_ICONS } from '../components/groceries/categoryIcons';

describe('CATEGORY_ICONS', () => {
  it('maps each grocery category that has an icon to it', () => {
    expect(CATEGORY_ICONS.fruits).toBe('cat-fruits');
    expect(CATEGORY_ICONS.household).toBe('cat-household');
  });

  it('gives no icon to other, so its heading shows the name alone', () => {
    expect(CATEGORY_ICONS.other).toBeUndefined();
  });
});
