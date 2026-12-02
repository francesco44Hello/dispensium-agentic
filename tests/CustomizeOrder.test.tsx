// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { act, render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { GroceryList } from '../components/groceries/GroceryList';
import { createGroceryService } from '../services/groceryService';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';

const HID = 'hh-1';

afterEach(() => {
  cleanup();
});

async function setup(names: string[] = [], savedOrder?: string[]) {
  const backend = createMemoryDataBackend();
  const groceries = createGroceryService(backend.groceries);
  const preferences = createPreferenceService(backend.preferences);
  for (const name of names) await groceries.addItem(HID, 'alice', name);
  if (savedOrder) await preferences.saveCategoryOrder('alice', savedOrder);
  render(<GroceryList householdId={HID} uid="alice" service={groceries} preferences={preferences} shops={createShopService(backend.shops)} />);
  return { preferences, backend };
}

const savedOrderOf = (preferences: ReturnType<typeof createPreferenceService>) => {
  let order: string[] = [];
  preferences.subscribeToCategoryOrder('alice', (next) => {
    order = next;
  })();
  return order;
};

const groupHeadings = () =>
  screen
    .getAllByRole('heading', { level: 2 })
    .map((h) => h.textContent)
    .filter((text) => text !== "What's missing?" && text !== 'Customize your list');

const openSheet = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Customize list' }));
  return screen.getByRole('dialog', { name: 'Customize your list' });
};

const sheetRows = (sheet: HTMLElement) => within(sheet).getAllByRole('listitem').map((li) => li.textContent);

describe('custom category order', () => {
  it('shows the list in first-appearance order when nothing is saved (today’s behaviour)', async () => {
    await setup(['milk', 'apple', 'bread']);
    await screen.findByRole('checkbox', { name: 'bread' });
    expect(groupHeadings()).toEqual(['dairy', 'fruits', 'bakery']);
  });

  it('shows the list in the saved order', async () => {
    await setup(['milk', 'apple', 'bread'], ['bakery', 'fruits']);
    await screen.findByRole('checkbox', { name: 'bread' });
    expect(groupHeadings()).toEqual(['bakery', 'fruits', 'dairy']);
  });

  it('puts a partly saved order first and the unsaved categories after, in default order', async () => {
    await setup(['milk', 'apple', 'bread'], ['bakery']);
    await screen.findByRole('checkbox', { name: 'bread' });
    expect(groupHeadings()).toEqual(['bakery', 'fruits', 'dairy']);
  });

  it('still shows an item whose category is not in the saved order', async () => {
    await setup(['milk', 'zzz unknown thing'], ['fruits']);
    expect(await screen.findByRole('checkbox', { name: 'zzz unknown thing' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'milk' })).toBeTruthy();
  });

  it('opens a Customize sheet on the Order tab, listing every category with its position', async () => {
    await setup();
    const sheet = await openSheet();
    const rows = sheetRows(sheet);
    expect(rows).toHaveLength(11);
    expect(rows[0]).toContain('fruits');
    expect(rows[0]).toContain('1');
    expect(rows[10]).toContain('other');
    expect(within(sheet).getByText('Only you see this order. It follows you on every device.')).toBeTruthy();
    // #116 added the Shops tab; the sheet still opens on Order.
    expect(within(sheet).getByRole('tab', { name: 'Order' }).getAttribute('aria-selected')).toBe('true');
  });

  it('disables moving the first category up and the last one down', async () => {
    await setup();
    const sheet = await openSheet();
    const up = within(sheet).getByRole('button', { name: 'Move fruits up' });
    const down = within(sheet).getByRole('button', { name: 'Move other down' });
    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(down.getAttribute('aria-disabled')).toBe('true');
    // Not a real disabled button: a disabled one drops focus when the user presses it.
    expect((up as HTMLButtonElement).disabled).toBe(false);
    expect((down as HTMLButtonElement).disabled).toBe(false);
  });

  it('does nothing when the first category is moved up', async () => {
    const { preferences } = await setup();
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Move fruits up' }));

    expect(sheetRows(sheet)[0]).toContain('fruits');
    expect(savedOrderOf(preferences)).toEqual([]);
  });

  it('moves a category with the arrows and saves it as it happens', async () => {
    const { preferences } = await setup(['milk', 'apple']);
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Move dairy up' }));

    await waitFor(() => expect(sheetRows(sheet)[1]).toContain('dairy'));
    expect(savedOrderOf(preferences).slice(0, 3)).toEqual(['fruits', 'dairy', 'vegetables']);
    expect(groupHeadings()).toEqual(['fruits', 'dairy']);
  });

  it('moves a category by dragging its handle', async () => {
    const { preferences } = await setup();
    const sheet = await openSheet();
    // jsdom has no layout: give each row a 50px box so the drag can measure them.
    within(sheet)
      .getAllByRole('listitem')
      .forEach((row, index) => {
        row.getBoundingClientRect = () => ({ top: index * 50, height: 50, bottom: index * 50 + 50 }) as DOMRect;
      });
    const handle = within(sheet).getByRole('button', { name: 'Drag fruits' });

    fireEvent.pointerDown(handle, { clientY: 25, pointerId: 1 });
    fireEvent.pointerMove(handle, { clientY: 130, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientY: 130, pointerId: 1 });

    await waitFor(() => expect(savedOrderOf(preferences).slice(0, 3)).toEqual(['vegetables', 'dairy', 'fruits']));
  });

  it('drops at the latest pointer position even when the drag ends before React re-renders', async () => {
    const { preferences } = await setup();
    const sheet = await openSheet();
    within(sheet)
      .getAllByRole('listitem')
      .forEach((row, index) => {
        row.getBoundingClientRect = () => ({ top: index * 50, height: 50, bottom: index * 50 + 50 }) as DOMRect;
      });
    const handle = within(sheet).getByRole('button', { name: 'Drag fruits' });

    // One batch: no render happens between the three events, so the handlers must read the latest drag, not a stale one.
    act(() => {
      fireEvent.pointerDown(handle, { clientY: 25, pointerId: 1 });
      fireEvent.pointerMove(handle, { clientY: 130, pointerId: 1 });
      fireEvent.pointerUp(handle, { clientY: 130, pointerId: 1 });
    });

    await waitFor(() => expect(savedOrderOf(preferences).slice(0, 3)).toEqual(['vegetables', 'dairy', 'fruits']));
  });

  it('resets to the default order', async () => {
    const { preferences } = await setup(['milk', 'apple'], ['household', 'dairy']);
    const sheet = await openSheet();
    expect(sheetRows(sheet)[0]).toContain('household');

    fireEvent.click(within(sheet).getByRole('button', { name: 'Reset to default order' }));

    await waitFor(() => expect(sheetRows(sheet)[0]).toContain('fruits'));
    expect(savedOrderOf(preferences)).toEqual([]);
  });

  it('closes with Done, with the close button and with Escape', async () => {
    await setup();
    let sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await openSheet();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('returns focus to the Customize button when the sheet closes', async () => {
    await setup();
    const sheet = await openSheet();
    fireEvent.click(within(sheet).getByRole('button', { name: 'Done' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Customize list' }));
  });

  it('keeps Tab inside the sheet: Tab from the last control (Done) goes to the first (Close)', async () => {
    await setup();
    const sheet = await openSheet();
    const done = within(sheet).getByRole('button', { name: 'Done' });
    done.focus();
    fireEvent.keyDown(done, { key: 'Tab' });
    expect(document.activeElement).toBe(within(sheet).getByRole('button', { name: 'Close' }));
  });

  it('keeps Shift+Tab inside the sheet: Shift+Tab from the first control (Close) goes to the last (Done)', async () => {
    await setup();
    const sheet = await openSheet();
    const close = within(sheet).getByRole('button', { name: 'Close' });
    close.focus();
    fireEvent.keyDown(close, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(within(sheet).getByRole('button', { name: 'Done' }));
  });

  it('keeps each person’s order separate', async () => {
    const backend = createMemoryDataBackend();
    const preferences = createPreferenceService(backend.preferences);
    await preferences.saveCategoryOrder('bob', ['household']);
    render(<GroceryList householdId={HID} uid="alice" service={createGroceryService(backend.groceries)} preferences={preferences} shops={createShopService(backend.shops)} />);
    const sheet = await openSheet();
    expect(sheetRows(sheet)[0]).toContain('fruits');
  });
});
