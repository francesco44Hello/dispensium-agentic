'use client';

import { useState, type RefObject } from 'react';
import { DEFAULT_CATEGORY_ORDER } from '../../constants/categories';
import { CATEGORY_KEYS, translateStored } from '../../i18n/messages';
import { useLocale } from '../i18n/LocaleProvider';
import { AppIcon } from '../icons/AppIcon';
import type { GroceryItem } from '../../types/grocery';
import type { Shop, ShopAssignments } from '../../types/shop';
import { CATEGORY_ICONS } from './categoryIcons';
import { CustomizeSheet } from './CustomizeSheet';
import styles from './MoveCategorySheet.module.css';

type Props = {
  item: GroceryItem;
  shops: Shop[];
  assignments: ShopAssignments;
  opener: RefObject<HTMLElement | null>;
  onClose: () => void;
  onPick: (category: string, remember: boolean) => void;
};

// "Where does Fairy go?": one tap on a category moves the item. Each category shows the shop it leads to,
// so choosing a category also chooses the shop. Remember is on by default, because most fixes are meant to stick.
export function MoveCategorySheet({ item, shops, assignments, opener, onClose, onPick }: Props) {
  const { t } = useLocale();
  const [remember, setRemember] = useState(true);
  // A category with no shop, or one pointing at a deleted shop, is bought anywhere.
  const shopName = (category: string) =>
    shops.find((shop) => shop.id === assignments[category])?.name ?? t('shops.any');

  return (
    <CustomizeSheet onClose={onClose} opener={opener} title={t('move.title', { name: item.name })}>
      <ul className={styles.grid}>
        {DEFAULT_CATEGORY_ORDER.map((category) => {
          const icon = CATEGORY_ICONS[category];
          return (
            <li key={category}>
              <button
                type="button"
                className={styles.category}
                aria-pressed={item.category === category}
                onClick={() => onPick(category, remember)}
              >
                {icon ? <AppIcon name={icon} className={styles.icon} /> : <span className={styles.icon} aria-hidden="true" />}
                <span className={styles.name}>{translateStored(category, CATEGORY_KEYS, t)}</span>
                <span className={styles.shop}>{shopName(category)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <label className={styles.remember}>
        <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
        <span>
          {t('move.remember')}
          <small>{t('move.rememberHint', { name: item.name })}</small>
        </span>
      </label>
    </CustomizeSheet>
  );
}
