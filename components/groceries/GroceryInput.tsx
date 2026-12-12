'use client';

import { useId, useState, type FormEvent, type KeyboardEvent } from 'react';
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
  // Names to offer for the text typed so far. Must be instant: it runs on every letter, on data already in memory.
  suggest?: (text: string) => string[];
};

export function GroceryInput({ onAdd, placeholder, addLabel, docked = false, suggest }: GroceryInputProps) {
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  // The suggestion highlighted with the arrow keys, by name: what is shown is what is added, even if its position moves.
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const listId = useId();
  const { t } = useLocale();
  const suggestions = open && suggest ? suggest(value) : [];
  const expanded = suggestions.length > 0;
  // -1 when nothing is highlighted, or the highlighted name is no longer shown: Enter then adds exactly what was typed.
  const active = highlighted === null ? -1 : suggestions.indexOf(highlighted);
  const optionId = (position: number) => `${listId}-${position}`;

  function close() {
    setOpen(false);
    setHighlighted(null);
  }

  function add(name: string) {
    onAdd(name);
    setValue('');
    close();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = (active >= 0 ? suggestions[active] : undefined) ?? value.trim();
    if (name) add(name);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!expanded) return;
    if (event.key === 'Escape') close();
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const last = suggestions.length - 1;
    const next = event.key === 'ArrowDown' ? (active >= last ? 0 : active + 1) : active <= 0 ? last : active - 1;
    setHighlighted(suggestions[next]);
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
        onChange={(event) => {
          setValue(event.target.value);
          setOpen(true);
          setHighlighted(null);
        }}
        {...(suggest && {
          role: 'combobox',
          autoComplete: 'off',
          'aria-autocomplete': 'list' as const,
          'aria-expanded': expanded,
          'aria-controls': expanded ? listId : undefined,
          'aria-activedescendant': expanded && active >= 0 ? optionId(active) : undefined,
          onKeyDown: handleKeyDown,
          onBlur: close,
        })}
      />
      <button type="submit" className={styles.submit} aria-label={addLabel ?? t('grocery.add')}>
        <MdOutlineAddCircleOutline aria-hidden="true" />
      </button>
      {expanded && (
        <ul id={listId} role="listbox" aria-label={t('grocery.suggestions')} className={styles.suggestions}>
          {suggestions.map((name, position) => (
            <li
              key={name}
              id={optionId(position)}
              role="option"
              aria-selected={position === active}
              className={styles.suggestion}
              // Keeps focus in the box, so the phone keyboard stays open for the next item.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => add(name)}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
