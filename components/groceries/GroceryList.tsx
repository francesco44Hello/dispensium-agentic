'use client';

import { useCallback, useRef, useState } from 'react';
import { MdTune } from 'react-icons/md';
import { groupByCategory } from '../../utils/groupByCategory';
import { useGroceries } from '../../hooks/useGroceries';
import { useCategoryOrder } from '../../hooks/useCategoryOrder';
import { groceryService as defaultService, preferenceService as defaultPreferences } from '../../services/dataClient';
import type { PreferenceService } from '../../services/preferenceService';
import type { GroceryErrorCode, GroceryService } from '../../services/groceryService';
import { CategoryGroup } from './CategoryGroup';
import { CategoryOrderList } from './CategoryOrderList';
import { CustomizeSheet } from './CustomizeSheet';
import { GroceryInput } from './GroceryInput';
import { useLocale } from '../i18n/LocaleProvider';
import type { MessageKey } from '../../i18n/messages';
import styles from './GroceryList.module.css';

const ERROR_KEYS: Record<GroceryErrorCode, MessageKey> = {
  'invalid-name': 'grocery.error.invalidName',
  'not-found': 'grocery.error.notFound',
  unknown: 'error.unknown',
};

type GroceryListProps = {
  householdId: string;
  uid: string;
  service?: GroceryService;
  preferences?: PreferenceService;
};

export function GroceryList({ householdId, uid, service = defaultService, preferences = defaultPreferences }: GroceryListProps) {
  const { items, error, addItem, setCompleted, clearCompleted } = useGroceries(householdId, uid, service);
  const categoryOrder = useCategoryOrder(uid, preferences);
  const [customizing, setCustomizing] = useState(false);
  const customizeRef = useRef<HTMLButtonElement>(null);
  const closeCustomize = useCallback(() => setCustomizing(false), []);
  const { t } = useLocale();

  if (items === null) {
    return (
      <p role="status" className={styles.status}>
        {t('grocery.loading')}
      </p>
    );
  }

  const hasCompleted = items.some((item) => item.completed);

  return (
    <section className={styles.list}>
      <div className={styles.titleRow}>
        <h2 className={styles.title}>{t('grocery.title')}</h2>
        <button
          ref={customizeRef}
          type="button"
          className={styles.customize}
          aria-label={t('customize.open')}
          aria-haspopup="dialog"
          onClick={() => setCustomizing(true)}
        >
          <MdTune aria-hidden="true" />
        </button>
      </div>

      <GroceryInput onAdd={addItem} />

      {error && (
        <p role="alert" className={styles.error}>
          {t(ERROR_KEYS[error])}
        </p>
      )}

      {items.length === 0 && <p className={styles.status}>{t('grocery.empty')}</p>}

      {items.length > 0 && (
        <div className={styles.groups}>
          {groupByCategory(items, categoryOrder.saved?.length ? categoryOrder.order : []).map((group) => (
            <CategoryGroup
              key={group.category}
              category={group.category}
              items={group.items}
              onToggle={setCompleted}
            />
          ))}
        </div>
      )}

      <div className={styles.footer}>
        <button type="button" className={styles.complete} onClick={clearCompleted} disabled={!hasCompleted}>
          {t('grocery.completed')}
        </button>
      </div>

      {customizing && (
        <CustomizeSheet
          onClose={closeCustomize}
          opener={customizeRef}
          footer={
            <>
              <button type="button" className={styles.reset} onClick={() => void categoryOrder.reset()}>
                {t('customize.reset')}
              </button>
              <button type="button" className={`${styles.complete} ${styles.done}`} onClick={closeCustomize}>
                {t('customize.done')}
              </button>
            </>
          }
        >
          {categoryOrder.failed && (
            <p role="alert" className={styles.error}>
              {t('customize.saveError')}
            </p>
          )}
          <CategoryOrderList order={categoryOrder.order} onChange={(order) => void categoryOrder.save(order)} />
        </CustomizeSheet>
      )}
    </section>
  );
}
