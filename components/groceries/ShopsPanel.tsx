'use client';

import { useState, type KeyboardEvent } from 'react';
import { MdCheck, MdDeleteOutline, MdOutlineEdit, MdStorefront } from 'react-icons/md';
import { DEFAULT_CATEGORY_ORDER } from '../../constants/categories';
import { CATEGORY_KEYS, translateStored } from '../../i18n/messages';
import { useLocale } from '../i18n/LocaleProvider';
import { AppIcon } from '../icons/AppIcon';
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

// The Shops tab: shared with the household. Each category sits in one shop card, or in Any shop.
export function ShopsPanel({ shops, assignments, onAdd, onRename, onDelete, onAssign }: Props) {
  const { t } = useLocale();
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  const known = new Set(shops.map((shop) => shop.id));
  const shopOf = (category: string) => {
    const id = assignments[category];
    return id !== undefined && known.has(id) ? id : null;
  };
  const label = (category: string) => translateStored(category, CATEGORY_KEYS, t);

  const startRename = (shop: Shop) => {
    setRenaming(shop.id);
    setDraft(shop.name);
  };

  const finishRename = (shop: Shop) => {
    if (renaming !== shop.id) return;
    setRenaming(null);
    if (draft.trim() !== shop.name) onRename(shop.id, draft);
  };

  const onRenameKey = (shop: Shop) => (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') finishRename(shop);
    if (event.key === 'Escape') {
      event.stopPropagation();
      setRenaming(null);
    }
  };

  const closeMenuOnEscape = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape') return;
    // Close only the menu, not the whole sheet.
    event.stopPropagation();
    event.nativeEvent.stopImmediatePropagation();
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
      <span key={category} className={styles.chipWrap}>
        <button
          type="button"
          className={open ? `${styles.chip} ${styles.selected}` : styles.chip}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpenMenu(open ? null : category)}
        >
          {icon && <AppIcon name={icon} className={styles.chipIcon} />}
          {label(category)}
        </button>
        {open && (
          <span
            className={styles.menu}
            role="menu"
            aria-label={t('shops.moveTo', { category: label(category) })}
            onKeyDown={closeMenuOnEscape}
          >
            <span className={styles.menuTitle} aria-hidden="true">
              {t('shops.moveTo', { category: label(category) })}
            </span>
            {[...shops.map((shop) => ({ id: shop.id as string | null, name: shop.name })), { id: null, name: t('shops.any') }].map(
              (target) => (
                <button
                  key={target.id ?? 'any'}
                  type="button"
                  role="menuitemradio"
                  aria-checked={target.id === current}
                  onClick={() => choose(target.id)}
                >
                  <MdStorefront aria-hidden="true" />
                  {target.name}
                  {target.id === current && <MdCheck className={styles.check} aria-hidden="true" />}
                </button>
              ),
            )}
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
          <MdStorefront className={styles.storeIcon} aria-hidden="true" />
          <h3 className={styles.name}>{t('shops.any')}</h3>
        </div>
        <div className={styles.chips}>{chipsFor(null).map((category) => chip(category, null))}</div>
      </section>
      <p className={styles.tapHint}>{t('shops.tapHint')}</p>
    </div>
  );
}
