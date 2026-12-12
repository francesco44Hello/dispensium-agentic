// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { GroceryList } from '../components/groceries/GroceryList';
import { createGroceryService } from '../services/groceryService';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';

const HID = 'hh-1';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

// Conad: milk + cheese (dairy), apple (fruits). Casa del Detersivo: soap (household). Any shop: bread (bakery).
async function setup() {
  const backend = createMemoryDataBackend();
  const groceries = createGroceryService(backend.groceries);
  const preferences = createPreferenceService(backend.preferences);
  const shops = createShopService(backend.shops);
  for (const name of ['milk', 'cheese', 'apple', 'soap', 'bread']) await groceries.addItem(HID, 'alice', name);
  const conad = await shops.addShop(HID, 'Conad');
  const casa = await shops.addShop(HID, 'Casa del Detersivo');
  await shops.assignCategory(HID, 'dairy', conad);
  await shops.assignCategory(HID, 'fruits', conad);
  await shops.assignCategory(HID, 'household', casa);
  await preferences.saveListView('alice', 'shop');
  const ui = () => <GroceryList householdId={HID} uid="alice" service={groceries} preferences={preferences} shops={shops} />;
  const view = render(ui());
  await screen.findByRole('tablist', { name: 'Shops' });
  return { groceries, preferences, shops, ui, view };
}

const chips = () =>
  within(screen.getByRole('tablist', { name: 'Shops' }))
    .getAllByRole('tab')
    .map((tab) => tab.textContent);
const selectChip = (name: RegExp) =>
  fireEvent.click(within(screen.getByRole('tablist', { name: 'Shops' })).getByRole('tab', { name }));

describe('shop tabs (By shop view)', () => {
  it('lists All, each shop with items, then Any shop, with items left', async () => {
    await setup();
    expect(chips()).toEqual(['All5', 'Conad3', 'Casa del Detersivo1', 'Any shop1']);
    expect(screen.getByRole('tab', { name: /^All/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('All shows every shop, as before', async () => {
    await setup();
    expect(screen.getAllByRole('heading', { name: /items?$/ }).map((h) => h.textContent)).toEqual([
      'Conad3 items',
      'Casa del Detersivo1 item',
      'Any shop1 item',
    ]);
  });

  it('shows only the chosen shop’s items', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    expect(screen.getByRole('tab', { name: /^Casa del Detersivo/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('checkbox', { name: 'soap' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'milk' })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: 'bread' })).toBeNull();
  });

  it('counts items left and marks a shop done when everything is ticked', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'soap' }));
    await waitFor(() => expect(chips()).toEqual(['All4', 'Conad3', 'Casa del Detersivo✓', 'Any shop1']));
  });

  it('moves to the next shop with the Next link, and has none on the last shop or on All', async () => {
    await setup();
    expect(screen.queryByRole('button', { name: /^Next:/ })).toBeNull();
    selectChip(/^Conad/);
    fireEvent.click(screen.getByRole('button', { name: 'Next: Casa del Detersivo · 1 left' }));
    expect(screen.getByRole('tab', { name: /^Casa del Detersivo/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Next: Any shop · 1 left' }));
    expect(screen.queryByRole('button', { name: /^Next:/ })).toBeNull();
  });

  it('remembers the chosen shop on this device', async () => {
    const { view, ui } = await setup();
    selectChip(/^Casa del Detersivo/);
    view.unmount();
    render(ui());
    await screen.findByRole('tablist', { name: 'Shops' });
    expect(screen.getByRole('tab', { name: /^Casa del Detersivo/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('falls back to All when the chosen shop has no items left to show', async () => {
    const { groceries } = await setup();
    selectChip(/^Casa del Detersivo/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'soap' }));
    await waitFor(() => expect(chips()).toContain('Casa del Detersivo✓'));
    await groceries.clearCompleted(HID);
    await waitFor(() => expect(screen.getByRole('tab', { name: /^All/ }).getAttribute('aria-selected')).toBe('true'));
  });

  it('says where a new item went when it belongs to another shop', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    fireEvent.change(screen.getByPlaceholderText(/add a grocery item/i), { target: { value: 'yogurt' } });
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    expect((await screen.findByRole('status')).textContent).toBe('Added to Conad');
    expect(screen.queryByRole('checkbox', { name: 'yogurt' })).toBeNull();
  });

  it('says nothing when the new item belongs to the shop shown', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    fireEvent.change(screen.getByPlaceholderText(/add a grocery item/i), { target: { value: 'sponge' } });
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    expect(await screen.findByRole('checkbox', { name: 'sponge' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('says nothing when the new item is refused', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    fireEvent.change(screen.getByPlaceholderText(/add a grocery item/i), { target: { value: '<>' } });
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('moves a ticked item from its shop into the basket, keeps the shop tab, and counts the banner by what is left', async () => {
    await setup();
    fireEvent.click(screen.getByRole('checkbox', { name: 'milk' }));

    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });
    expect(within(basket).getByRole('checkbox', { name: 'milk' })).toBeTruthy();
    await waitFor(() =>
      expect(screen.getAllByRole('heading', { name: /items?$/ }).map((h) => h.textContent)[0]).toBe('Conad2 items'),
    );

    selectChip(/^Casa del Detersivo/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'soap' }));
    await screen.findByRole('region', { name: 'In the basket · 2' });
    expect(screen.getByRole('tab', { name: /^Casa del Detersivo/ }).getAttribute('aria-selected')).toBe('true');
  });

  it('has no shop chips in the By category view', async () => {
    await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Customize list' }));
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Customize your list' })).getByRole('button', { name: 'By category' }));
    await waitFor(() => expect(screen.queryByRole('tablist', { name: 'Shops' })).toBeNull());
  });

  it('announces a finished shop as all done', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    fireEvent.click(screen.getByRole('checkbox', { name: 'soap' }));
    await waitFor(() => expect(screen.getByRole('tab', { name: /Casa del Detersivo.*all done/ })).toBeTruthy());
    const doneMark = within(screen.getByRole('tab', { name: /Casa del Detersivo/ })).getByRole('img', { name: 'all done' });
    expect(doneMark.textContent).toBe('✓');
  });

  it('predicts the shop from the name the service stores, after blocked characters are removed', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    // Raw, 'ap<ple' splits into 'ap' and 'ple' (Any shop). Stored as 'apple' it is fruit, which is Conad.
    fireEvent.change(screen.getByPlaceholderText(/add a grocery item/i), { target: { value: 'ap<ple' } });
    fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    expect((await screen.findByRole('status')).textContent).toBe('Added to Conad');
  });
});

describe('shop tabs keyboard (tablist pattern)', () => {
  const tablist = () => screen.getByRole('tablist', { name: 'Shops' });
  const chip = (name: RegExp) => within(tablist()).getByRole('tab', { name });
  const chipTabs = () => within(tablist()).getAllByRole('tab');
  const tabStops = () => chipTabs().map((tab) => tab.getAttribute('tabindex'));

  it('gives the tab stop to the selected chip only (roving tabindex)', async () => {
    await setup();
    expect(tabStops()).toEqual(['0', '-1', '-1', '-1']);
    selectChip(/^Conad/);
    expect(tabStops()).toEqual(['-1', '0', '-1', '-1']);
  });

  it('ArrowRight and ArrowLeft select and focus the next and previous chip, wrapping at the ends', async () => {
    await setup();
    fireEvent.keyDown(chip(/^All/), { key: 'ArrowRight' });
    expect(chip(/^Conad/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^Conad/));

    fireEvent.keyDown(chip(/^Conad/), { key: 'ArrowRight' });
    expect(chip(/^Casa del Detersivo/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^Casa del Detersivo/));

    fireEvent.keyDown(chip(/^Casa del Detersivo/), { key: 'ArrowLeft' });
    expect(chip(/^Conad/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^Conad/));

    fireEvent.keyDown(chip(/^Conad/), { key: 'ArrowLeft' });
    expect(chip(/^All/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^All/));

    // Wrap: left from the first chip goes to the last (Any shop), right from the last goes to the first (All).
    fireEvent.keyDown(chip(/^All/), { key: 'ArrowLeft' });
    expect(chip(/^Any shop/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^Any shop/));

    fireEvent.keyDown(chip(/^Any shop/), { key: 'ArrowRight' });
    expect(chip(/^All/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^All/));
  });

  it('Home and End select and focus the first and last chip', async () => {
    await setup();
    selectChip(/^Conad/);
    fireEvent.keyDown(chip(/^Conad/), { key: 'End' });
    expect(chip(/^Any shop/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^Any shop/));

    fireEvent.keyDown(chip(/^Any shop/), { key: 'Home' });
    expect(chip(/^All/).getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(chip(/^All/));
  });
});

describe('the Added to note timing', () => {
  const addItemUi = async (name: string) => {
    fireEvent.change(screen.getByPlaceholderText(/add a grocery item/i), { target: { value: name } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /add item/i }));
    });
  };

  afterEach(() => {
    vi.useRealTimers();
  });

  it('goes away 4 seconds after the item is added', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await addItemUi('yogurt');
    expect(screen.getByRole('status').textContent).toBe('Added to Conad');
    act(() => vi.advanceTimersByTime(3999));
    expect(screen.getByRole('status')).toBeTruthy();
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('restarts the 4 seconds when a second item goes to the same shop', async () => {
    await setup();
    selectChip(/^Casa del Detersivo/);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await addItemUi('yogurt');
    act(() => vi.advanceTimersByTime(3000));
    await addItemUi('butter');
    act(() => vi.advanceTimersByTime(3999));
    expect(screen.getByRole('status').textContent).toBe('Added to Conad');
    act(() => vi.advanceTimersByTime(1));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('shows no note on All', async () => {
    await setup();
    await addItemUi('yogurt');
    expect(screen.queryByRole('status')).toBeNull();
  });
});
