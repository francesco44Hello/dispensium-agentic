'use client';

import { useState, type FormEvent } from 'react';
import { MdOutlineAddCircleOutline } from 'react-icons/md';
import { useLocale } from '../i18n/LocaleProvider';
import styles from './GroceryInput.module.css';

type GroceryInputProps = {
  onAdd: (name: string) => void;
  // The same input adds shops in the Customize sheet.
  placeholder?: string;
  addLabel?: string;
  // The shopping list's add box: a glass bar fixed above the bottom nav, by the thumb.
  docked?: boolean;
};

export function GroceryInput({ onAdd, placeholder, addLabel, docked = false }: GroceryInputProps) {
  const [value, setValue] = useState('');
  const { t } = useLocale();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = value.trim();
    if (!name) return;
    onAdd(name);
    setValue('');
  }

  return (
    <form
      className={docked ? `${styles.form} ${styles.docked}` : styles.form}
      aria-label={docked ? t('grocery.addBar') : undefined}
      onSubmit={handleSubmit}
    >
      <input
        type="text"
        className={styles.input}
        placeholder={placeholder ?? t('grocery.placeholder')}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      <button type="submit" className={styles.submit} aria-label={addLabel ?? t('grocery.add')}>
        <MdOutlineAddCircleOutline aria-hidden="true" />
      </button>
    </form>
  );
}
