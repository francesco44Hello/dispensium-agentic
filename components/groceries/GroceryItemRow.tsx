'use client';

import type { MouseEvent } from 'react';
import { MdChevronRight, MdMoreVert } from 'react-icons/md';
import { FALLBACK_CATEGORY } from '../../constants/categories';
import { useLocale } from '../i18n/LocaleProvider';
import type { GroceryItem } from '../../types/grocery';
import styles from './GroceryItemRow.module.css';

type GroceryItemRowProps = {
  item: GroceryItem;
  onToggle: (id: string, completed: boolean) => void;
  // Opens the "Where does it go?" sheet. The button is passed so focus can go back to it.
  onMove?: (item: GroceryItem, opener: HTMLButtonElement) => void;
};

export function GroceryItemRow({ item, onToggle, onMove }: GroceryItemRowProps) {
  const { t } = useLocale();
  // An item in Other gets a visible Choose button; every other item gets a quiet ⋮.
  const needsCategory = item.category === FALLBACK_CATEGORY;
  const move = (event: MouseEvent<HTMLButtonElement>) => onMove?.(item, event.currentTarget);

  return (
    <li className={onMove ? `${styles.row} ${styles.withAction}` : styles.row}>
      <label className={styles.label}>
        <input
          type="checkbox"
          checked={item.completed}
          data-item-id={item.id}
          onChange={() => onToggle(item.id, !item.completed)}
        />
        <span className={item.completed ? styles.done : undefined}>{item.name}</span>
      </label>
      {onMove && needsCategory && (
        <button
          type="button"
          className={styles.choose}
          aria-haspopup="dialog"
          aria-label={t('move.chooseLabel', { name: item.name })}
          onClick={move}
        >
          {t('move.choose')}
          <MdChevronRight aria-hidden="true" />
        </button>
      )}
      {onMove && !needsCategory && (
        <button
          type="button"
          className={styles.more}
          aria-haspopup="dialog"
          aria-label={t('move.open', { name: item.name })}
          onClick={move}
        >
          <MdMoreVert aria-hidden="true" />
        </button>
      )}
    </li>
  );
}
