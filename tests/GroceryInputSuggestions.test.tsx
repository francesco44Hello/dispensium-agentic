// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { GroceryInput } from '../components/groceries/GroceryInput';
import { GroceryList } from '../components/groceries/GroceryList';
import { createGroceryService } from '../services/groceryService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';

afterEach(cleanup);

const suggest = (text: string) => (text.startsWith('cip') ? ['Cipolla', 'Cipolle'] : []);

function setup() {
  const onAdd = vi.fn();
  const view = render(<GroceryInput docked onAdd={onAdd} suggest={suggest} />);
  const input = screen.getByRole<HTMLInputElement>('combobox');
  input.focus();
  const type = (value: string) => fireEvent.change(input, { target: { value } });
  const rerender = (next: (text: string) => string[]) =>
    view.rerender(<GroceryInput docked onAdd={onAdd} suggest={next} />);
  return { onAdd, input, type, rerender };
}

const options = () => screen.queryAllByRole('option').map((option) => option.textContent);

describe('GroceryInput suggestions', () => {
  it('shows suggestions while typing and says so to screen readers', () => {
    const { input, type } = setup();
    expect(input.getAttribute('aria-expanded')).toBe('false');
    type('cip');
    expect(options()).toEqual(['Cipolla', 'Cipolle']);
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(screen.getByRole('listbox', { name: 'Suggestions' }).id);
    type('xyz');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('adds the tapped suggestion, empties the box and keeps the keyboard open', () => {
    const { onAdd, input, type } = setup();
    type('cip');
    const option = screen.getByRole('option', { name: 'Cipolle' });
    const press = createEvent.mouseDown(option);
    fireEvent(option, press);
    expect(press.defaultPrevented).toBe(true);
    fireEvent.click(option);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Cipolle');
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('adds exactly what was typed when nothing is highlighted', () => {
    const { onAdd, input, type } = setup();
    type('cip');
    fireEvent.submit(input);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('cip');
  });

  it('moves through suggestions with the arrows and adds the highlighted one with Enter', () => {
    const { onAdd, input, type } = setup();
    type('cip');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const second = screen.getByRole('option', { name: 'Cipolle' });
    expect(second.getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(second.id);
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.submit(input);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Cipolla');
  });

  it('moves up from nothing to the last suggestion', () => {
    const { onAdd, input, type } = setup();
    type('cip');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    const last = screen.getByRole('option', { name: 'Cipolle' });
    expect(last.getAttribute('aria-selected')).toBe('true');
    expect(input.getAttribute('aria-activedescendant')).toBe(last.id);
    fireEvent.submit(input);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Cipolle');
  });

  it('closes on Escape while a suggestion is highlighted, so the next submit adds the typed text', () => {
    const { onAdd, input, type } = setup();
    type('cip');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(screen.getByRole('option', { name: 'Cipolla' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.getAttribute('aria-activedescendant')).toBeNull();
    fireEvent.submit(input);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('cip');
  });

  it('keeps the highlighted name when its position changes, and adds that name', () => {
    const { onAdd, input, type, rerender } = setup();
    type('cip');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    rerender(() => ['Cipolle', 'Cipollina']);
    expect(screen.getByRole('option', { name: 'Cipolle' }).getAttribute('aria-selected')).toBe('true');
    fireEvent.submit(input);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('Cipolle');
  });

  it('highlights nothing and adds the typed text when the highlighted name is no longer shown', () => {
    const { onAdd, input, type, rerender } = setup();
    type('cip');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    rerender(() => ['Cipolla', 'Cipollina']);
    expect(options()).toEqual(['Cipolla', 'Cipollina']);
    expect(screen.queryAllByRole('option').some((option) => option.getAttribute('aria-selected') === 'true')).toBe(false);
    expect(input.getAttribute('aria-activedescendant')).toBeNull();
    fireEvent.submit(input);
    expect(onAdd).toHaveBeenCalledExactlyOnceWith('cip');
  });

  it('closes on Escape and when the box loses focus, and opens again on the next letter', () => {
    const { input, type } = setup();
    type('cip');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.value).toBe('cip');
    type('cipo');
    expect(options()).toHaveLength(2);
    fireEvent.blur(input);
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('stays a plain text box without suggestions, as in the shops sheet', () => {
    render(<GroceryInput onAdd={vi.fn()} />);
    expect(screen.queryByRole('combobox')).toBeNull();
    expect(screen.getByRole('textbox')).toBeTruthy();
  });
});

describe('GroceryList suggestions', () => {
  it('suggests known products, leaves out what is still to buy, and adds without reading the list again', async () => {
    const service = createGroceryService(createMemoryDataBackend().groceries);
    const subscribe = vi.spyOn(service, 'subscribeToGroceries');
    const add = vi.spyOn(service, 'addItem');
    render(
      <GroceryList
        householdId="hh-1"
        uid="alice"
        service={service}
        preferences={createPreferenceService(createMemoryDataBackend().preferences)}
        shops={createShopService(createMemoryDataBackend().shops)}
      />,
    );
    const input = await screen.findByRole('combobox');
    input.focus();
    for (const value of ['c', 'ci', 'cip', 'cipo']) fireEvent.change(input, { target: { value } });
    expect(options()).toContain('Cipolle');
    expect(add).not.toHaveBeenCalled();
    expect(subscribe).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('option', { name: 'Cipolle' }));
    expect(add).toHaveBeenCalledExactlyOnceWith('hh-1', 'alice', 'Cipolle');
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Cipolle' })).toBeTruthy());

    fireEvent.change(input, { target: { value: 'cipo' } });
    expect(options()).not.toContain('Cipolle');
    expect(options()).toContain('Cipolla');
  });
});
