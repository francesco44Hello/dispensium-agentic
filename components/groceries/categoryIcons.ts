import type { AppIconName } from '../icons/AppIcon';

// 'other' has no icon in the set, so its heading shows the name alone.
export const CATEGORY_ICONS: Partial<Record<string, AppIconName>> = {
  fruits: 'cat-fruits',
  vegetables: 'cat-vegetables',
  dairy: 'cat-dairy',
  meat: 'cat-meat',
  fish: 'cat-fish',
  bakery: 'cat-bakery',
  pantry: 'cat-pantry-shelf',
  snacks: 'cat-snacks',
  drinks: 'cat-drinks',
  household: 'cat-household',
};
