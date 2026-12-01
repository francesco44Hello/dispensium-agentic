'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { MdClose, MdPerson } from 'react-icons/md';
import { useLocale } from '../i18n/LocaleProvider';
import styles from './CustomizeSheet.module.css';

type Props = {
  onClose: () => void;
  footer: ReactNode;
  children: ReactNode;
};

// Bottom sheet over the list. Escape, the close button and the scrim all close it.
// The Shops tab arrives with #116; until then the sheet shows the Order panel only.
export function CustomizeSheet({ onClose, footer, children }: Props) {
  const { t } = useLocale();
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      <div className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.grabber} aria-hidden="true" />
        <div className={styles.header}>
          <h2 className={styles.title} id={titleId}>
            {t('customize.title')}
          </h2>
          <button ref={closeRef} type="button" className={styles.close} aria-label={t('customize.close')} onClick={onClose}>
            <MdClose aria-hidden="true" />
          </button>
        </div>
        <p className={styles.hint}>
          <MdPerson aria-hidden="true" />
          {t('customize.orderHint')}
        </p>
        {children}
        <div className={styles.footer}>{footer}</div>
      </div>
    </>
  );
}
