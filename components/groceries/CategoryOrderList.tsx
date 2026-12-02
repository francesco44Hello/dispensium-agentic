'use client';

import { useRef, useState, type PointerEvent } from 'react';
import { MdChecklist, MdDragIndicator, MdKeyboardArrowDown, MdKeyboardArrowUp } from 'react-icons/md';
import { CATEGORY_KEYS, translateStored } from '../../i18n/messages';
import { useLocale } from '../i18n/LocaleProvider';
import { AppIcon } from '../icons/AppIcon';
import { dropIndex, moveCategory } from '../../utils/categoryOrder';
import { CATEGORY_ICONS } from './categoryIcons';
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
  // The ref is what the pointer handlers read, so they always see the latest drag, even before React re-renders.
  // The state only drives the rendering.
  const dragRef = useRef<Drag | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);

  const updateDrag = (next: Drag | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const rowMiddles = () =>
    [...(listRef.current?.children ?? [])].map((row) => {
      const box = row.getBoundingClientRect();
      return box.top + box.height / 2;
    });

  const startDrag = (index: number) => (event: PointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture?.(event.pointerId);
    updateDrag({ from: index, to: index });
  };

  const moveDrag = (event: PointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    if (!current) return;
    // Rows are measured as shown, where the dragged row already sits at current.to.
    const to = dropIndex(event.clientY, rowMiddles(), current.to);
    if (to !== current.to) updateDrag({ ...current, to });
  };

  const endDrag = () => {
    const current = dragRef.current;
    if (current && current.to !== current.from) onChange(moveCategory(order, current.from, current.to));
    updateDrag(null);
  };

  const shown = drag ? moveCategory(order, drag.from, drag.to) : order;
  const last = shown.length - 1;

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
              onPointerCancel={() => updateDrag(null)}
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
              {/* aria-disabled, not disabled: a disabled button drops focus, so the click is ignored instead. */}
              <button
                type="button"
                aria-label={t('customize.moveUp', { category: label })}
                aria-disabled={index === 0}
                onClick={() => {
                  if (index > 0) onChange(moveCategory(order, index, index - 1));
                }}
              >
                <MdKeyboardArrowUp aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label={t('customize.moveDown', { category: label })}
                aria-disabled={index === last}
                onClick={() => {
                  if (index < last) onChange(moveCategory(order, index, index + 1));
                }}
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
