// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { GroceryList } from '../components/groceries/GroceryList';
import { createGroceryService } from '../services/groceryService';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import type { ListView } from '../types/shop';

const HID = 'hh-1';

afterEach(() => {
  cleanup();
});

async function setup(names: string[] = []) {
  const backend = createMemoryDataBackend();
  const groceries = createGroceryService(backend.groceries);
  const preferences = createPreferenceService(backend.preferences);
  const shops = createShopService(backend.shops);
  for (const name of names) await groceries.addItem(HID, 'alice', name);
  const renderFor = (uid: string) => (
    <GroceryList key={uid} householdId={HID} uid={uid} service={groceries} preferences={preferences} shops={shops} />
  );
  const view = render(renderFor('alice'));
  return { backend, groceries, preferences, shops, renderFor, view };
}

const openShopsTab = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Customize list' }));
  const sheet = screen.getByRole('dialog', { name: 'Customize your list' });
  fireEvent.click(within(sheet).getByRole('tab', { name: 'Shops' }));
  return sheet;
};

const addShop = (sheet: HTMLElement, name: string) => {
  fireEvent.change(within(sheet).getByPlaceholderText('Add a shop (e.g., Conad)'), { target: { value: name } });
  fireEvent.click(within(sheet).getByRole('button', { name: 'Add shop' }));
};

const chipsIn = (card: HTMLElement) =>
  within(card)
    .queryAllByRole('button', { name: /^(fruits|vegetables|dairy|meat|fish|bakery|pantry|snacks|drinks|household|other)$/ })
    .map((chip) => chip.textContent);

const moveTo = (sheet: HTMLElement, from: string, category: string, target: string) => {
  fireEvent.click(within(within(sheet).getByRole('region', { name: from })).getByRole('button', { name: category }));
  const menu = within(sheet).getByRole('menu', { name: `Move ${category} to` });
  fireEvent.click(within(menu).getByRole('menuitemradio', { name: target }));
};

const viewOf = (preferences: ReturnType<typeof createPreferenceService>, uid: string) => {
  let view: ListView = 'category';
  preferences.subscribeToListView(uid, (next) => {
    view = next;
  })();
  return view;
};

describe('Shops tab', () => {
  it('switches between the Order and Shops tabs', async () => {
    await setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Customize list' }));
    const sheet = screen.getByRole('dialog', { name: 'Customize your list' });
    expect(within(sheet).getByRole('tab', { name: 'Order' }).getAttribute('aria-selected')).toBe('true');
    expect(within(sheet).getByRole('button', { name: 'Move fruits down' })).toBeTruthy();

    fireEvent.click(within(sheet).getByRole('tab', { name: 'Shops' }));

    expect(within(sheet).getByRole('tab', { name: 'Shops' }).getAttribute('aria-selected')).toBe('true');
    expect(within(sheet).getByText('Shops are shared with your household. Grouping the list by shop is up to you.')).toBeTruthy();
    expect(within(sheet).queryByRole('button', { name: 'Move fruits down' })).toBeNull();
  });

  it('starts with every category under Any shop', async () => {
    await setup();
    const sheet = await openShopsTab();
    expect(chipsIn(within(sheet).getByRole('region', { name: 'Any shop' }))).toHaveLength(11);
  });

  it('adds a shop, and refuses a blank or blocked name', async () => {
    await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    expect(await within(sheet).findByRole('region', { name: 'Conad' })).toBeTruthy();

    addShop(sheet, '<>');
    expect((await within(sheet).findByRole('alert')).textContent).toMatch(/shop name/i);
  });

  it('moves a category to a shop and back to Any shop with the Move menu', async () => {
    await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    await within(sheet).findByRole('region', { name: 'Conad' });

    moveTo(sheet, 'Any shop', 'dairy', 'Conad');
    await waitFor(() => expect(chipsIn(within(sheet).getByRole('region', { name: 'Conad' }))).toEqual(['dairy']));
    expect(chipsIn(within(sheet).getByRole('region', { name: 'Any shop' }))).not.toContain('dairy');

    moveTo(sheet, 'Conad', 'dairy', 'Any shop');
    await waitFor(() => expect(chipsIn(within(sheet).getByRole('region', { name: 'Conad' }))).toEqual([]));
  });

  it('marks the current shop in the Move menu and closes it with Escape without closing the sheet', async () => {
    await setup();
    const sheet = await openShopsTab();
    fireEvent.click(within(within(sheet).getByRole('region', { name: 'Any shop' })).getByRole('button', { name: 'fish' }));
    const menu = within(sheet).getByRole('menu', { name: 'Move fish to' });
    expect(within(menu).getByRole('menuitemradio', { name: 'Any shop' }).getAttribute('aria-checked')).toBe('true');

    fireEvent.keyDown(menu, { key: 'Escape' });

    expect(within(sheet).queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Customize your list' })).toBeTruthy();
  });

  it('renames a shop', async () => {
    await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Rename Conad' }));
    const input = within(sheet).getByRole('textbox', { name: 'Shop name' });
    fireEvent.change(input, { target: { value: 'Conad City' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(await within(sheet).findByRole('region', { name: 'Conad City' })).toBeTruthy();
  });

  it('deleting a shop moves its categories back to Any shop and keeps every item', async () => {
    await setup(['milk']);
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    await within(sheet).findByRole('region', { name: 'Conad' });
    moveTo(sheet, 'Any shop', 'dairy', 'Conad');
    await waitFor(() => expect(chipsIn(within(sheet).getByRole('region', { name: 'Conad' }))).toEqual(['dairy']));

    fireEvent.click(within(sheet).getByRole('button', { name: 'Delete Conad' }));

    await waitFor(() => expect(within(sheet).queryByRole('region', { name: 'Conad' })).toBeNull());
    expect(chipsIn(within(sheet).getByRole('region', { name: 'Any shop' }))).toContain('dairy');
    expect(screen.getByRole('checkbox', { name: 'milk' })).toBeTruthy();
  });
});

describe('By shop view', () => {
  it('hides the view switch until the household has a shop', async () => {
    const { shops } = await setup(['milk']);
    await screen.findByRole('checkbox', { name: 'milk' });
    expect(screen.queryByRole('group', { name: 'Group the list' })).toBeNull();

    await shops.addShop(HID, 'Conad');

    expect(await screen.findByRole('group', { name: 'Group the list' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'By category' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('groups the list under shop banners with item counts, Any shop last, and remembers the choice per person', async () => {
    const { shops, preferences } = await setup(['milk', 'cheese', 'bread']);
    const conad = await shops.addShop(HID, 'Conad');
    await shops.assignCategory(HID, 'dairy', conad);

    fireEvent.click(await screen.findByRole('button', { name: 'By shop' }));

    const banners = await screen.findAllByRole('heading', { name: /items?$/ });
    expect(banners.map((b) => b.textContent)).toEqual(['Conad2 items', 'Any shop1 item']);
    expect(screen.getByRole('button', { name: 'By shop' }).getAttribute('aria-pressed')).toBe('true');
    expect(viewOf(preferences, 'alice')).toBe('shop');
    expect(viewOf(preferences, 'bob')).toBe('category');
  });

  it('shows shops and assignments made by another household member live', async () => {
    const { shops, renderFor } = await setup(['milk']);
    render(renderFor('carol'));
    const conad = await shops.addShop(HID, 'Conad');
    await shops.assignCategory(HID, 'dairy', conad);

    await waitFor(() => expect(screen.getAllByRole('group', { name: 'Group the list' })).toHaveLength(2));
  });
});
