'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MdChecklist, MdStorefront } from 'react-icons/md';
import { useLocale } from '../i18n/LocaleProvider';
import { ALL_TAB, type ShopTab } from '../../utils/shopTabs';
import styles from './ShopTabs.module.css';

type Props = {
  tabs: ShopTab[];
  selected: string;
  panelId: string;
  onSelect: (key: string) => void;
};

export const shopTabId = (key: string) => `shop-tab-${key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

// The chip that arrow, Home or End key lands on, wrapping at both ends. Null for any other key.
function keyTarget(key: string, index: number, count: number): number | null {
  switch (key) {
    case 'ArrowRight':
      return (index + 1) % count;
    case 'ArrowLeft':
      return (index - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

// One chip per shop in the By shop view: All, the shops, then Any shop. Counts are items still to buy.
export function ShopTabs({ tabs, selected, panelId, onSelect }: Props) {
  const { t } = useLocale();
  const chipRefs = useRef(new Map<string, HTMLButtonElement>());
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [stuck, setStuck] = useState(false);

  // A zero-height marker sits just above the row. Once it has scrolled off the top, the row is pinned,
  // and it gets a frosted band so the items passing underneath stay out of the way.
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setStuck(!entry.isIntersecting && entry.boundingClientRect.top < 0);
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);
  const nameOf = (tab: ShopTab) => (tab.key === ALL_TAB ? t('shopTabs.all') : (tab.shop?.name ?? t('shops.any')));

  // Tablist pattern: the arrow keys, Home and End select the chip they land on and move focus onto it.
  const onChipKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const target = keyTarget(event.key, index, tabs.length);
    if (target === null) return;
    event.preventDefault();
    const tab = tabs[target];
    if (!tab) return;
    onSelect(tab.key);
    chipRefs.current.get(tab.key)?.focus();
  };

  return (
    <>
      <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />
      <div
        className={stuck ? `${styles.tabs} ${styles.stuck}` : styles.tabs}
        role="tablist"
        aria-label={t('shopTabs.label')}
        data-stuck={stuck}
      >
        {tabs.map((tab, index) => {
          const done = tab.total > 0 && tab.left === 0;
          return (
            <button
              key={tab.key}
              ref={(element) => {
                if (element) chipRefs.current.set(tab.key, element);
                else chipRefs.current.delete(tab.key);
              }}
              id={shopTabId(tab.key)}
              type="button"
              role="tab"
              aria-selected={tab.key === selected}
              // Roving tab stop: only the selected chip is in the Tab order; arrows reach the others.
              tabIndex={tab.key === selected ? 0 : -1}
              aria-controls={panelId}
              onClick={() => onSelect(tab.key)}
              onKeyDown={(event) => onChipKey(event, index)}
            >
              {tab.shop ? <MdStorefront aria-hidden="true" /> : <MdChecklist aria-hidden="true" />}
              <span className={styles.name}>{nameOf(tab)}</span>
              {done ? (
                <span role="img" className={`${styles.count} ${styles.done}`} aria-label={t('shopTabs.done')}>
                  ✓
                </span>
              ) : (
                <span className={styles.count}>{tab.left}</span>
              )}
            </button>
          );
        })}
      </div>
    </>
  );
}
