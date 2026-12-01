'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { MdCheck, MdChecklist, MdDeleteOutline, MdOutlineEdit, MdStorefront } from 'react-icons/md';
import { DEFAULT_CATEGORY_ORDER } from '../../constants/categories';
import { CATEGORY_KEYS, translateStored } from '../../i18n/messages';
import { useLocale } from '../i18n/LocaleProvider';
import { AppIcon } from '../icons/AppIcon';
import { shopIdFor } from '../../utils/shopAssignments';
import { CATEGORY_ICONS } from './categoryIcons';
import { GroceryInput } from './GroceryInput';
import type { Shop, ShopAssignments } from '../../types/shop';
import styles from './ShopsPanel.module.css';

type Props = {
  shops: Shop[];
  assignments: ShopAssignments;
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onAssign: (category: string, shopId: string | null) => void;
};

// A row in the Move menu: one shop, or Any shop (id null).
type MoveTarget = { id: string | null; name: string };

// The Shops tab: shared with the household. Each category sits in one shop card, or in Any shop.
export function ShopsPanel({ shops, assignments, onAdd, onRename, onDelete, onAssign }: Props) {
  const { t } = useLocale();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const menuRef = useRef<HTMLSpanElement>(null);
  // Set once a rename is decided (saved or cancelled). Enter, blur and Escape can all fire for one edit,
  // so this makes sure it is saved at most once and a cancelled rename is never saved.
  const renameDecided = useRef(false);

  const shopIds = new Set(shops.map((shop) => shop.id));
  const shopOf = (category: string) => shopIdFor(category, assignments, shopIds);
  const label = (category: string) => translateStored(category, CATEGORY_KEYS, t);
  const targets: MoveTarget[] = [
    ...shops.map((shop): MoveTarget => ({ id: shop.id, name: shop.name })),
    { id: null, name: t('shops.any') },
  ];

  // Opening a Move menu puts focus on the shop it currently shows.
  useEffect(() => {
    if (openMenu === null) return;
    menuRef.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus();
  }, [openMenu]);

  const startRename = (shop: Shop) => {
    renameDecided.current = false;
    setRenaming(shop.id);
    setDraft(shop.name);
  };

  const finishRename = (shop: Shop) => {
    if (renameDecided.current) return;
    renameDecided.current = true;
    setRenaming(null);
    if (draft.trim() !== shop.name) onRename(shop.id, draft);
  };

  const cancelRename = () => {
    renameDecided.current = true;
    setRenaming(null);
  };

  const onRenameKey = (shop: Shop) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') finishRename(shop);
    if (event.key === 'Escape') {
      // Escape cancels the rename and never reaches the sheet.
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      cancelRename();
    }
  };

  // ArrowDown and ArrowUp move between the menu rows, wrapping at both ends.
  const onMenuKey = (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const items = [...(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? [])];
    if (items.length === 0) return;
    const at = items.findIndex((item) => item === document.activeElement);
    const step = event.key === 'ArrowDown' ? 1 : -1;
    const next = at === -1 ? (step === 1 ? 0 : items.length - 1) : (at + step + items.length) % items.length;
    items.at(next)?.focus();
  };

  // Escape, from the chip or from inside its menu, closes only that menu and returns focus to the chip.
  // The event stops here so the sheet's own Escape handler never sees it.
  const onChipWrapKey = (category: string) => (event: KeyboardEvent<HTMLSpanElement>) => {
    if (event.key !== 'Escape' || openMenu !== category) return;
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
    event.currentTarget.querySelector<HTMLButtonElement>('[aria-haspopup="menu"]')?.focus();
    setOpenMenu(null);
  };

  const chip = (category: string, current: string | null) => {
    const icon = CATEGORY_ICONS[category];
    const open = openMenu === category;
    const choose = (shopId: string | null) => {
      setOpenMenu(null);
      if (shopId !== current) onAssign(category, shopId);
    };
    return (
      <span key={category} className={styles.chipWrap} onKeyDown={onChipWrapKey(category)}>
        <button
          type="button"
          className={open ? `${styles.chip} ${styles.selected}` : styles.chip}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpenMenu(open ? null : category)}
        >
          {icon ? (
            <AppIcon name={icon} className={styles.chipIcon} />
          ) : (
            <MdChecklist className={styles.chipIcon} aria-hidden="true" />
          )}
          {label(category)}
        </button>
        {open && (
          <span
            ref={menuRef}
            className={styles.menu}
            role="menu"
            aria-label={t('shops.moveTo', { category: label(category) })}
            onKeyDown={onMenuKey}
          >
            <span className={styles.menuTitle} aria-hidden="true">
              {t('shops.moveTo', { category: label(category) })}
            </span>
            {targets.map((target) => (
              <button
                key={target.id ?? 'any'}
                type="button"
                role="menuitemradio"
                aria-checked={target.id === current}
                onClick={() => choose(target.id)}
              >
                {target.id === null ? (
                  <MdChecklist aria-hidden="true" />
                ) : (
                  <MdStorefront aria-hidden="true" />
                )}
                {target.name}
                {target.id === current && <MdCheck className={styles.check} aria-hidden="true" />}
              </button>
            ))}
          </span>
        )}
      </span>
    );
  };

  const chipsFor = (shopId: string | null) => DEFAULT_CATEGORY_ORDER.filter((category) => shopOf(category) === shopId);

  return (
    <div className={styles.panel}>
      <GroceryInput onAdd={onAdd} placeholder={t('shops.placeholder')} addLabel={t('shops.add')} />
      {shops.map((shop) => {
        const chips = chipsFor(shop.id);
        return (
          <section key={shop.id} className={styles.card} aria-label={shop.name}>
            <div className={styles.header}>
              <MdStorefront className={styles.storeIcon} aria-hidden="true" />
              {renaming === shop.id ? (
                <input
                  className={styles.nameInput}
                  aria-label={t('shops.nameLabel')}
                  value={draft}
                  maxLength={40}
                  autoFocus
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onRenameKey(shop)}
                  onBlur={() => finishRename(shop)}
                />
              ) : (
                <h3 className={styles.name}>{shop.name}</h3>
              )}
              <button
                type="button"
                className={styles.iconButton}
                aria-label={t('shops.rename', { shop: shop.name })}
                onClick={() => startRename(shop)}
              >
                <MdOutlineEdit aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.iconButton}
                aria-label={t('shops.delete', { shop: shop.name })}
                onClick={() => onDelete(shop.id)}
              >
                <MdDeleteOutline aria-hidden="true" />
              </button>
            </div>
            <div className={styles.chips}>
              {chips.length > 0 ? (
                chips.map((category) => chip(category, shop.id))
              ) : (
                <span className={styles.empty}>{t('shops.noCategories')}</span>
              )}
            </div>
          </section>
        );
      })}
      <section className={`${styles.card} ${styles.anyShop}`} aria-label={t('shops.any')}>
        <div className={styles.header}>
          <MdChecklist className={styles.storeIcon} aria-hidden="true" />
          <h3 className={styles.name}>{t('shops.any')}</h3>
        </div>
        <div className={styles.chips}>{chipsFor(null).map((category) => chip(category, null))}</div>
      </section>
      <p className={styles.tapHint}>{t('shops.tapHint')}</p>
    </div>
  );
}
