'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { MdChecklist, MdChevronRight, MdStorefront, MdTune } from 'react-icons/md';
import { groupByCategory } from '../../utils/groupByCategory';
import { groupByShop } from '../../utils/groupByShop';
import { splitBasket, stillToBuy } from '../../utils/basket';
import { getCategory, mergeCategoryMaps } from '../../utils/categorize';
import { sanitizeInput } from '../../utils/sanitizeInput';
import { buildSuggestionIndex, suggestItems } from '../../utils/suggestItems';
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
import type { GroceryErrorCode, GroceryService, MoveUndo } from '../../services/groceryService';
import type { GroceryItem } from '../../types/grocery';
import { Basket } from './Basket';
import { CategoryGroup } from './CategoryGroup';
import { CategoryOrderList } from './CategoryOrderList';
import { CustomizeSheet } from './CustomizeSheet';
import { CATEGORY_ICONS } from './categoryIcons';
import { AppIcon } from '../icons/AppIcon';
import { MoveCategorySheet } from './MoveCategorySheet';
import { GroceryInput } from './GroceryInput';
import { ShopSection } from './ShopSection';
import { ShopTabs, shopTabId } from './ShopTabs';
import { ShopsPanel } from './ShopsPanel';
import { useLocale } from '../i18n/LocaleProvider';
import { CATEGORY_KEYS, translateStored, type MessageKey } from '../../i18n/messages';
import styles from './GroceryList.module.css';
import segmented from './Segmented.module.css';

const ERROR_KEYS: Record<GroceryErrorCode, MessageKey> = {
  'invalid-name': 'grocery.error.invalidName',
  'invalid-category': 'error.unknown',
  'not-found': 'grocery.error.notFound',
  unknown: 'error.unknown',
};

const SHOP_ERROR_KEYS: Record<ShopErrorCode, MessageKey> = {
  'invalid-name': 'shops.error.invalidName',
  'invalid-category': 'error.unknown',
  unknown: 'error.unknown',
};

type Tab = 'order' | 'shops';

// One toast at a time: where a new item went, or a move with its Undo.
type Toast = { kind: 'added'; shop: string } | { kind: 'moved'; text: string; category: string; undo: MoveUndo };

// The item whose checkbox keeps focus, and the state its tick asked for (focus waits for that state to land).
type PendingFocus = { id: string; completed: boolean };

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
  const { items, categoryMap, learned, error, addItem, setCompleted, clearCompleted, moveItem, undoMove } = useGroceries(
    householdId,
    uid,
    service,
  );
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
  // Shown for a few seconds (longer when it has Undo). A new object per add or move restarts the timer.
  const [toast, setToast] = useState<Toast | null>(null);
  // The item whose "Where does it go?" sheet is open, and the button that opened it (focus goes back there).
  const [moving, setMoving] = useState<GroceryItem | null>(null);
  const moveOpenerRef = useRef<HTMLElement | null>(null);
  const closeMove = useCallback(() => setMoving(null), []);
  const undoRef = useRef<HTMLButtonElement>(null);
  // The section, the list heading, and the item whose checkbox keeps focus after it moves between groups.
  const listRef = useRef<HTMLElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusItemRef = useRef<PendingFocus | null>(null);
  const { t } = useLocale();

  useEffect(() => {
    if (toast === null) return;
    const timer = window.setTimeout(() => setToast(null), toast.kind === 'moved' ? 6000 : 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // The opener of the move sheet leaves the list when its item changes group, so focus goes to Undo instead.
  useEffect(() => {
    if (toast?.kind === 'moved') undoRef.current?.focus();
  }, [toast]);

  // A tick moves the row to another group, which remounts it and drops focus; put focus back on the same item.
  // Wait for the write to land (the item shows the requested state), so an earlier change from someone else
  // does not use up the pending focus.
  useEffect(() => {
    const pending = focusItemRef.current;
    if (pending === null || items === null) return;
    const item = items.find((candidate) => candidate.id === pending.id);
    if (item === undefined) {
      focusItemRef.current = null;
      return;
    }
    if (item.completed !== pending.completed) return;
    focusItemRef.current = null;
    // Only take focus back when the remounted row dropped it, never from wherever the person has moved on to.
    const active = document.activeElement;
    if (active !== null && active !== document.body) return;
    const boxes = listRef.current?.querySelectorAll<HTMLInputElement>('input[data-item-id]') ?? [];
    // preventScroll: the page stays where the person is, even when the item went to the basket far below.
    Array.from(boxes).find((box) => box.dataset.itemId === pending.id)?.focus({ preventScroll: true });
  }, [items]);

  // Suggestions come from what the app already has in memory: this list, the names the household taught it and the
  // built-in products. Nothing is requested while typing.
  const suggestionIndex = useMemo(
    () =>
      buildSuggestionIndex(
        [...(items ?? []).map((item) => item.name), ...Object.keys(learned)],
        Object.values(mergeCategoryMaps(defaultCategoryMap, categoryMap)).flat(),
      ),
    [items, learned, categoryMap],
  );

  if (items === null) {
    return (
      <p role="status" className={styles.status}>
        {t('grocery.loading')}
      </p>
    );
  }

  // Ticked items leave their groups for the basket at the end of the list.
  const { toBuy, basket } = splitBasket(items);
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
    const category = getCategory(sanitizeInput(name).trim(), mergeCategoryMaps(defaultCategoryMap, categoryMap), learned);
    const target = shopTabForCategory(category, shops.assignments, shops.shops);
    if (target === shopTab) return;
    setToast({ kind: 'added', shop: shops.shops.find((shop) => shopTabKey(shop.id) === target)?.name ?? t('shops.any') });
  };

  const goToShop = (key: string) => {
    selectShopTab(key);
    setToast(null);
  };

  const openMove = (item: GroceryItem, opener: HTMLButtonElement) => {
    moveOpenerRef.current = opener;
    setMoving(item);
  };

  const pickCategory = async (category: string, remember: boolean) => {
    if (moving === null) return;
    const item = moving;
    setMoving(null);
    const undo = await moveItem(item, category, remember);
    if (undo === null) return;
    const params = { name: item.name, category: translateStored(category, CATEGORY_KEYS, t) };
    setToast({ kind: 'moved', text: t(undo.key === null ? 'move.moved' : 'move.remembered', params), category, undo });
  };

  const undoLastMove = (undo: MoveUndo) => {
    setToast(null);
    void undoMove(undo);
  };

  const toggleItem = (id: string, completed: boolean) => {
    const pending: PendingFocus = { id, completed };
    focusItemRef.current = pending;
    // A failed save leaves the item where it was, so nothing should take focus later.
    void setCompleted(id, completed).then((ok) => {
      if (!ok && focusItemRef.current === pending) focusItemRef.current = null;
    });
  };

  // Clear unmounts the basket, so focus goes to the list heading rather than being lost.
  // preventScroll keeps a long list where it is instead of jumping to the top.
  const clearBasket = () => {
    void clearCompleted();
    titleRef.current?.focus({ preventScroll: true });
  };

  // Other has no icon, so a move to Other shows the text alone.
  const movedIcon = toast?.kind === 'moved' ? CATEGORY_ICONS[toast.category] : undefined;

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
    <section ref={listRef} className={styles.list}>
      <div className={styles.titleRow}>
        <h2 ref={titleRef} tabIndex={-1} className={styles.title}>
          {t('grocery.title')}
        </h2>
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

      {/* First in reading order, but shown as a glass bar fixed above the bottom nav. */}
      <GroceryInput
        docked
        onAdd={(name) => void add(name)}
        suggest={(text) => suggestItems(text, suggestionIndex, toBuy.map((item) => item.name))}
      />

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
                {stillToBuy(shopTabs.find((tab) => tab.key === ALL_TAB)?.sections ?? []).map((section) => (
                  <ShopSection key={section.shop?.id ?? 'any'} section={section} onToggle={toggleItem} onMove={openMove} />
                ))}
              </div>
            ) : (
              <div className={styles.groups}>
                {stillToBuy(shownShop?.sections ?? []).flatMap((section) => section.groups).map((group) => (
                  <CategoryGroup
                    key={group.category}
                    category={group.category}
                    items={group.items}
                    onToggle={toggleItem}
                    onMove={openMove}
                  />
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

      {toast?.kind === 'added' && (
        <p role="status" className={styles.addedToast}>
          <MdStorefront aria-hidden="true" />
          {t('shopTabs.added', { shop: toast.shop })}
        </p>
      )}

      {toast?.kind === 'moved' && (
        <p role="status" className={styles.addedToast}>
          {movedIcon && <AppIcon name={movedIcon} />}
          {toast.text}
          <button ref={undoRef} type="button" className={styles.toastUndo} onClick={() => undoLastMove(toast.undo)}>
            {t('move.undo')}
          </button>
        </p>
      )}

      {items.length > 0 && !byShop && (
        <div className={styles.groups}>
          {groupByCategory(toBuy, order).map((group) => (
            <CategoryGroup
              key={group.category}
              category={group.category}
              items={group.items}
              onToggle={toggleItem}
              onMove={openMove}
            />
          ))}
        </div>
      )}

      <Basket items={basket} onToggle={toggleItem} onClear={clearBasket} />

      {moving !== null && (
        <MoveCategorySheet
          item={moving}
          shops={shops.shops}
          assignments={shops.assignments}
          opener={moveOpenerRef}
          onClose={closeMove}
          onPick={(category, remember) => void pickCategory(category, remember)}
        />
      )}

      {customizing && (
        <CustomizeSheet
          onClose={closeCustomize}
          opener={customizeRef}
          hint={tab === 'order' ? t('customize.orderHint') : t('shops.hint')}
          hintIcon={tab === 'order' ? 'person' : 'group'}
          tabs={
            <>
              {shops.shops.length > 0 && (
                <>
                  <p className={styles.sheetLabel}>{t('list.showList')}</p>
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
                  {listView.failed && (
                    <p role="alert" className={styles.error}>
                      {t('list.viewSaveError')}
                    </p>
                  )}
                  <hr className={styles.sheetDivider} />
                </>
              )}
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
            </>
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
