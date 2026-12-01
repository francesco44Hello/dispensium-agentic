'use client';

import { CATEGORY_KEYS, translateStored } from '../../i18n/messages';
import { useLocale } from '../i18n/LocaleProvider';
import { AppIcon } from '../icons/AppIcon';
import type { GroceryItem } from '../../types/grocery';
import { GroceryItemRow } from './GroceryItemRow';
import { CATEGORY_ICONS } from './categoryIcons';
import styles from './CategoryGroup.module.css';

type CategoryGroupProps = {
  category: string;
  items: GroceryItem[];
  onToggle: (id: string, completed: boolean) => void;
};

export function CategoryGroup({ category, items, onToggle }: CategoryGroupProps) {
  const { t } = useLocale();
  const label = translateStored(category, CATEGORY_KEYS, t);
  const icon = CATEGORY_ICONS[category];
  return (
    <section className={styles.group}>
      <h2 className={styles.heading}>
        {icon && <AppIcon name={icon} className={styles.icon} />}
        {label}
      </h2>
      <ul className={styles.items}>
        {items.map((item) => (
          <GroceryItemRow key={item.id} item={item} onToggle={onToggle} />
        ))}
      </ul>
    </section>
  );
}
