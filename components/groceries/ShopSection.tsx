'use client';

import { MdChecklist, MdStorefront } from 'react-icons/md';
import { useLocale } from '../i18n/LocaleProvider';
import { CategoryGroup } from './CategoryGroup';
import type { ShopSection as Section } from '../../utils/groupByShop';
import type { GroceryItem } from '../../types/grocery';
import styles from './ShopSection.module.css';

type Props = {
  section: Section;
  onToggle: (id: string, completed: boolean) => void;
  onMove?: (item: GroceryItem, opener: HTMLButtonElement) => void;
};

// One shop in the By shop view: a navy banner with the item count, then its categories.
export function ShopSection({ section, onToggle, onMove }: Props) {
  const { t } = useLocale();
  const name = section.shop?.name ?? t('shops.any');
  const count = section.count === 1 ? t('shops.itemCountOne') : t('shops.itemCount', { count: String(section.count) });
  return (
    <section className={styles.section}>
      <h2 className={section.shop ? styles.banner : `${styles.banner} ${styles.anyShop}`}>
        {section.shop ? <MdStorefront aria-hidden="true" /> : <MdChecklist aria-hidden="true" />}
        {name}
        <span className={styles.count}>{count}</span>
      </h2>
      {section.groups.map((group) => (
        <CategoryGroup key={group.category} category={group.category} items={group.items} onToggle={onToggle} onMove={onMove} />
      ))}
    </section>
  );
}
