'use client';

import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { MdChecklist, MdChevronRight, MdStorefront, MdTune } from 'react-icons/md';
import { groupByCategory } from '../../utils/groupByCategory';
import { groupByShop } from '../../utils/groupByShop';
import { getCategory, mergeCategoryMaps } from '../../utils/categorize';
import { sanitizeInput } from '../../utils/sanitizeInput';
import { ALL_TAB, buildShopTabs, nextShopTab, resolveShopTab, shopTabForCategory, shopTabKey } from '../../utils/shopTabs';
import { defaultCategoryMap } from '../../constants/categories';
import { useGroceries } from '../../hooks/useGroceries';
import { useCategoryOrder } from '../../hooks/useCategoryOrder';
import { useListView } from '../../hooks/useListView';
import { useShops } from '../../hooks/useShops';
import { useSelectedShopTab } from '../../hooks/useSelectedShopTab';
import {
  groceryService as defaultService,
  preferenceService as defaultPreferences,
  shopService as defaultShops,
} from '../../services/dataClient';
import type { PreferenceService } from '../../services/preferenceService';
import type { ShopErrorCode, ShopService } from '../../services/shopService';
import type { GroceryErrorCode, GroceryService } from '../../services/groceryService';
import { CategoryGroup } from './CategoryGroup';
import { CategoryOrderList } from './CategoryOrderList';
import { CustomizeSheet } from './CustomizeSheet';
import { GroceryInput } from './GroceryInput';
import { ShopSection } from './ShopSection';
import { ShopTabs, shopTabId } from './ShopTabs';
import { ShopsPanel } from './ShopsPanel';
import { useLocale } from '../i18n/LocaleProvider';
import type { MessageKey } from '../../i18n/messages';
import styles from './GroceryList.module.css';
import segmented from './Segmented.module.css';

const ERROR_KEYS: Record<GroceryErrorCode, MessageKey> = {
  'invalid-name': 'grocery.error.invalidName',
  'not-found': 'grocery.error.notFound',
  unknown: 'error.unknown',
};

const SHOP_ERROR_KEYS: Record<ShopErrorCode, MessageKey> = {
  'invalid-name': 'shops.error.invalidName',
  'invalid-category': 'error.unknown',
  unknown: 'error.unknown',
};

type Tab = 'order' | 'shops';

type GroceryListProps = {
  householdId: string;
  uid: string;
  service?: GroceryService;
  preferences?: PreferenceService;
  shops?: ShopService;
};

export function GroceryList({
  householdId,
  uid,
  service = defaultService,
  preferences = defaultPreferences,
  shops: shopService = defaultShops,
}: GroceryListProps) {
  const { items, categoryMap, error, addItem, setCompleted, clearCompleted } = useGroceries(householdId, uid, service);
  const categoryOrder = useCategoryOrder(uid, preferences);
  const shops = useShops(householdId, shopService);
  const listView = useListView(uid, preferences);
  const [customizing, setCustomizing] = useState(false);
  const [tab, setTab] = useState<Tab>('order');
  const customizeRef = useRef<HTMLButtonElement>(null);
  const tabsId = useId();
  const orderTabRef = useRef<HTMLButtonElement>(null);
  const shopsTabRef = useRef<HTMLButtonElement>(null);
  const closeCustomize = useCallback(() => setCustomizing(false), []);
  const [savedShopTab, selectShopTab] = useSelectedShopTab(householdId);
  const shopPanelId = useId();
  // "Added to Conad": the shop a new item went to, shown for a few seconds. A new object per add restarts the timer.
  const [addedTo, setAddedTo] = useState<{ shop: string } | null>(null);
  const { t } = useLocale();

  useEffect(() => {
    if (addedTo === null) return;
    const timer = window.setTimeout(() => setAddedTo(null), 4000);
    return () => window.clearTimeout(timer);
  }, [addedTo]);

  if (items === null) {
    return (
      <p role="status" className={styles.status}>
        {t('grocery.loading')}
      </p>
    );
  }

  const hasCompleted = items.some((item) => item.completed);
  // The person's order once they saved one; otherwise today's first-appearance order.
  const order = categoryOrder.saved?.length ? categoryOrder.order : [];
  // The switch shows only once the household has a shop; without shops the list is always By category.
  const byShop = shops.shops.length > 0 && listView.view === 'shop';
  const shopTabs = byShop ? buildShopTabs(groupByShop(items, shops.shops, shops.assignments, order)) : [];
  const shopTab = resolveShopTab(shopTabs, savedShopTab);
  const shownShop = shopTabs.find((candidate) => candidate.key === shopTab);
  const nextShop = nextShopTab(shopTabs, shopTab);

  // In one shop's view, a new item that belongs elsewhere would seem to vanish, so say where it went.
  const add = async (name: string) => {
    if (!(await addItem(name)) || !byShop || shopTab === ALL_TAB) return;
    // Same cleaning as groceryService, so the shop predicted is the one the stored name lands in.
    const category = getCategory(sanitizeInput(name).trim(), mergeCategoryMaps(defaultCategoryMap, categoryMap));
    const target = shopTabForCategory(category, shops.assignments, shops.shops);
    if (target === shopTab) return;
    setAddedTo({ shop: shops.shops.find((shop) => shopTabKey(shop.id) === target)?.name ?? t('shops.any') });
  };

  const goToShop = (key: string) => {
    selectShopTab(key);
    setAddedTo(null);
  };

  const tabId = (name: Tab) => `${tabsId}-${name}`;
  const panelId = `${tabsId}-panel`;

  // Two tabs: either arrow key switches to the other one and moves focus onto it.
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next: Tab = tab === 'order' ? 'shops' : 'order';
    setTab(next);
    (next === 'order' ? orderTabRef : shopsTabRef).current?.focus();
  };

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

      <GroceryInput onAdd={(name) => void add(name)} />

      {shops.shops.length > 0 && (
        <div className={segmented.segmented} role="group" aria-label={t('list.groupBy')}>
          <button type="button" aria-pressed={!byShop} onClick={() => void listView.setView('category')}>
            <MdChecklist aria-hidden="true" />
            {t('list.byCategory')}
          </button>
          <button type="button" aria-pressed={byShop} onClick={() => void listView.setView('shop')}>
            <MdStorefront aria-hidden="true" />
            {t('list.byShop')}
          </button>
        </div>
      )}

      {listView.failed && (
        <p role="alert" className={styles.error}>
          {t('list.viewSaveError')}
        </p>
      )}

      {error && (
        <p role="alert" className={styles.error}>
          {t(ERROR_KEYS[error])}
        </p>
      )}

      {items.length === 0 && <p className={styles.status}>{t('grocery.empty')}</p>}

      {items.length > 0 && byShop && (
        <>
          <ShopTabs tabs={shopTabs} selected={shopTab} panelId={shopPanelId} onSelect={goToShop} />
          <div id={shopPanelId} role="tabpanel" aria-labelledby={shopTabId(shopTab)}>
            {shopTab === ALL_TAB ? (
              <div className={styles.shopSections}>
                {(shopTabs.find((tab) => tab.key === ALL_TAB)?.sections ?? []).map((section) => (
                  <ShopSection key={section.shop?.id ?? 'any'} section={section} onToggle={setCompleted} />
                ))}
              </div>
            ) : (
              <div className={styles.groups}>
                {shownShop?.sections.flatMap((section) => section.groups).map((group) => (
                  <CategoryGroup key={group.category} category={group.category} items={group.items} onToggle={setCompleted} />
                ))}
              </div>
            )}
            {nextShop && (
              <button type="button" className={styles.nextShop} onClick={() => goToShop(nextShop.key)}>
                {t('shopTabs.next', { shop: nextShop.shop?.name ?? t('shops.any'), count: String(nextShop.left) })}
                <MdChevronRight aria-hidden="true" />
              </button>
            )}
          </div>
        </>
      )}

      {addedTo !== null && (
        <p role="status" className={styles.addedToast}>
          <MdStorefront aria-hidden="true" />
          {t('shopTabs.added', { shop: addedTo.shop })}
        </p>
      )}

      {items.length > 0 && !byShop && (
        <div className={styles.groups}>
          {groupByCategory(items, order).map((group) => (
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
          hint={tab === 'order' ? t('customize.orderHint') : t('shops.hint')}
          hintIcon={tab === 'order' ? 'person' : 'group'}
          tabs={
            <div className={segmented.segmented} role="tablist" aria-label={t('customize.sections')}>
              <button
                ref={orderTabRef}
                id={tabId('order')}
                type="button"
                role="tab"
                aria-selected={tab === 'order'}
                aria-controls={panelId}
                onKeyDown={onTabKey}
                onClick={() => setTab('order')}
              >
                <MdTune aria-hidden="true" />
                {t('customize.tabOrder')}
              </button>
              <button
                ref={shopsTabRef}
                id={tabId('shops')}
                type="button"
                role="tab"
                aria-selected={tab === 'shops'}
                aria-controls={panelId}
                onKeyDown={onTabKey}
                onClick={() => setTab('shops')}
              >
                <MdStorefront aria-hidden="true" />
                {t('customize.tabShops')}
              </button>
            </div>
          }
          footer={
            <>
              {tab === 'order' ? (
                <button type="button" className={styles.reset} onClick={() => void categoryOrder.reset()}>
                  {t('customize.reset')}
                </button>
              ) : (
                <span />
              )}
              <button type="button" className={`${styles.complete} ${styles.done}`} onClick={closeCustomize}>
                {t('customize.done')}
              </button>
            </>
          }
        >
          <div id={panelId} role="tabpanel" aria-labelledby={tabId(tab)}>
            {tab === 'order' && categoryOrder.failed && (
              <p role="alert" className={styles.error}>
                {t('customize.saveError')}
              </p>
            )}
            {tab === 'shops' && shops.error && (
              <p role="alert" className={styles.error}>
                {t(SHOP_ERROR_KEYS[shops.error])}
              </p>
            )}
            {tab === 'order' ? (
              <CategoryOrderList order={categoryOrder.order} onChange={(next) => void categoryOrder.save(next)} />
            ) : (
              <ShopsPanel
                shops={shops.shops}
                assignments={shops.assignments}
                onAdd={(name) => void shops.addShop(name)}
                onRename={(id, name) => void shops.renameShop(id, name)}
                onDelete={(id) => void shops.deleteShop(id)}
                onAssign={(category, shopId) => void shops.assignCategory(category, shopId)}
              />
            )}
          </div>
        </CustomizeSheet>
      )}
    </section>
  );
}
