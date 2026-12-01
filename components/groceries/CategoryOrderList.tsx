'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { MdChecklist, MdDragIndicator, MdKeyboardArrowDown, MdKeyboardArrowUp } from 'react-icons/md';
import { CATEGORY_KEYS, translateStored } from '../../i18n/messages';
import { useLocale } from '../i18n/LocaleProvider';
import { AppIcon } from '../icons/AppIcon';
import { dropIndex, moveCategory } from '../../utils/categoryOrder';
import { CATEGORY_ICONS } from './CategoryGroup';
import styles from './CategoryOrderList.module.css';

type Props = {
  order: string[];
  onChange: (order: string[]) => void;
};

type Drag = { from: number; to: number };

// Reorder by dragging the handle (pointer events, so touch and mouse both work) or with the arrow buttons,
// which also serve keyboard and screen reader users.
export function CategoryOrderList({ order, onChange }: Props) {
  const { t } = useLocale();
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const rowMiddles = () =>
    [...(listRef.current?.children ?? [])].map((row) => {
      const box = row.getBoundingClientRect();
      return box.top + box.height / 2;
    });

  const startDrag = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setDrag({ from: index, to: index });
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    // Rows are measured as shown, where the dragged row already sits at drag.to.
    const to = dropIndex(event.clientY, rowMiddles(), drag.to);
    if (to !== drag.to) setDrag({ ...drag, to });
  };

  const endDrag = () => {
    if (drag && drag.to !== drag.from) onChange(moveCategory(order, drag.from, drag.to));
    setDrag(null);
  };

  const shown = drag ? moveCategory(order, drag.from, drag.to) : order;

  return (
    <ul ref={listRef} className={styles.list}>
      {shown.map((category, index) => {
        const label = translateStored(category, CATEGORY_KEYS, t);
        const icon = CATEGORY_ICONS[category];
        const lifted = drag !== null && index === drag.to;
        const from = order.indexOf(category);
        return (
          <li key={category} className={lifted ? `${styles.row} ${styles.lifted}` : styles.row}>
            <button
              type="button"
              className={styles.handle}
              aria-label={t('customize.drag', { category: label })}
              onPointerDown={startDrag(from)}
              onPointerMove={moveDrag}
              onPointerUp={endDrag}
              onPointerCancel={() => setDrag(null)}
            >
              <MdDragIndicator aria-hidden="true" />
            </button>
            {icon ? (
              <AppIcon name={icon} className={styles.icon} />
            ) : (
              <MdChecklist className={styles.icon} aria-hidden="true" />
            )}
            <span className={styles.name}>{label}</span>
            <span className={styles.position}>{index + 1}</span>
            <span className={styles.move}>
              <button
                type="button"
                aria-label={t('customize.moveUp', { category: label })}
                disabled={index === 0}
                onClick={() => onChange(moveCategory(order, index, index - 1))}
              >
                <MdKeyboardArrowUp aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={t('customize.moveDown', { category: label })}
                disabled={index === shown.length - 1}
                onClick={() => onChange(moveCategory(order, index, index + 1))}
              >
                <MdKeyboardArrowDown aria-hidden="true" />
              </button>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
