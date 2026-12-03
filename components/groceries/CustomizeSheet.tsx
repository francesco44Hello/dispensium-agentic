'use client';

import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react';
import { MdClose, MdGroups, MdPerson } from 'react-icons/md';
import { useLocale } from '../i18n/LocaleProvider';
import styles from './CustomizeSheet.module.css';

type Props = {
  onClose: () => void;
  // The control that opened the sheet. Focus goes back to it on close.
  opener: RefObject<HTMLElement | null>;
  // Defaults to "Customize your list"; the move sheet passes its own.
  title?: ReactNode;
  // Tab bar under the title, and the one-line hint for the open tab with its icon.
  tabs?: ReactNode;
  hint?: string;
  hintIcon?: 'person' | 'group';
  footer?: ReactNode;
  children: ReactNode;
};

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

// Bottom sheet over the list. Escape, the close button and the scrim all close it.
// Focus starts on the close button, stays inside the sheet while it is open, and goes back to the opener on close.
export function CustomizeSheet({ onClose, opener, title, tabs, hint, hintIcon, footer, children }: Props) {
  const { t } = useLocale();
  const HintIcon = hintIcon === 'group' ? MdGroups : MdPerson;
  const titleId = useId();
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Mount only: move focus into the sheet, and hand it back to the opener when the sheet unmounts.
  useEffect(() => {
    const trigger = opener.current;
    closeRef.current?.focus();
    return () => trigger?.focus();
  }, [opener]);

  useEffect(() => {
    // Tab moves through the sheet's controls and wraps at both ends, so focus never reaches the page behind it.
    const trapTab = (event: KeyboardEvent) => {
      const sheet = sheetRef.current;
      const controls = sheet?.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = controls?.[0];
      const last = controls?.[controls.length - 1];
      if (!sheet || !first || !last) return;
      const active = document.activeElement;
      const outside = !(active instanceof Node && sheet.contains(active));
      if (event.shiftKey && (active === first || outside)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || outside)) {
        event.preventDefault();
        first.focus();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'Tab') trapTab(event);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      <div ref={sheetRef} className={styles.sheet} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className={styles.grabber} aria-hidden="true" />
        <div className={styles.header}>
          <h2 className={styles.title} id={titleId}>
            {title ?? t('customize.title')}
          </h2>
          <button ref={closeRef} type="button" className={styles.close} aria-label={t('customize.close')} onClick={onClose}>
            <MdClose aria-hidden="true" />
          </button>
        </div>
        {tabs}
        {hint && (
          <p className={styles.hint}>
            <HintIcon aria-hidden="true" />
            {hint}
          </p>
        )}
        {children}
        {footer && <div className={styles.footer}>{footer}</div>}
      </div>
    </>
  );
}
