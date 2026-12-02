'use client';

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

// One chip per shop in the By shop view: All, the shops, then Any shop. Counts are items still to buy.
export function ShopTabs({ tabs, selected, panelId, onSelect }: Props) {
  const { t } = useLocale();
  const nameOf = (tab: ShopTab) => (tab.key === ALL_TAB ? t('shopTabs.all') : (tab.shop?.name ?? t('shops.any')));
  return (
    <div className={styles.tabs} role="tablist" aria-label={t('shopTabs.label')}>
      {tabs.map((tab) => {
        const done = tab.total > 0 && tab.left === 0;
        return (
          <button
            key={tab.key}
            id={shopTabId(tab.key)}
            type="button"
            role="tab"
            aria-selected={tab.key === selected}
            aria-controls={panelId}
            onClick={() => onSelect(tab.key)}
          >
            {tab.shop ? <MdStorefront aria-hidden="true" /> : <MdChecklist aria-hidden="true" />}
            <span className={styles.name}>{nameOf(tab)}</span>
            {done ? (
              <span className={`${styles.count} ${styles.done}`} aria-label={t('shopTabs.done')}>
                ✓
              </span>
            ) : (
              <span className={styles.count}>{tab.left}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
