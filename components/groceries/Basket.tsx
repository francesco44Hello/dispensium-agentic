'use client';

import { useId } from 'react';
import { MdCheck, MdDeleteOutline } from 'react-icons/md';
import { useLocale } from '../i18n/LocaleProvider';
import type { GroceryItem } from '../../types/grocery';
import { GroceryItemRow } from './GroceryItemRow';
import group from './CategoryGroup.module.css';
import styles from './Basket.module.css';

type BasketProps = {
  items: GroceryItem[];
  onToggle: (id: string, completed: boolean) => void;
  onClear: () => void;
};

// Ticked items wait here, crossed out, at the end of the list. Clear removes them for the whole household.
export function Basket({ items, onToggle, onClear }: BasketProps) {
  const { t } = useLocale();
  const headingId = useId();
  if (items.length === 0) return null;

  return (
    <section className={`${group.group} ${styles.basket}`} aria-labelledby={headingId}>
      <div className={`${group.heading} ${styles.heading}`}>
        <h2 id={headingId} className={styles.title}>
          <MdCheck aria-hidden="true" />
          {t('basket.title', { count: String(items.length) })}
        </h2>
        <button type="button" className={styles.clear} aria-label={t('basket.clearLabel')} onClick={onClear}>
          <MdDeleteOutline aria-hidden="true" />
          {t('basket.clear')}
        </button>
      </div>
      <ul className={`${group.items} ${styles.items}`}>
        {items.map((item) => (
          <GroceryItemRow key={item.id} item={item} onToggle={onToggle} />
        ))}
      </ul>
    </section>
  );
}
