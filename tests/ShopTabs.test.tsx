// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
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

  it('has no shop chips in the By category view', async () => {
    await setup();
    fireEvent.click(screen.getByRole('button', { name: 'By category' }));
    await waitFor(() => expect(screen.queryByRole('tablist', { name: 'Shops' })).toBeNull());
  });
});
