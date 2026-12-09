// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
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

// The By category / By shop switch lives in the Customize sheet, under "Show the list".
const openCustomize = async (index = 0) => {
  fireEvent.click((await screen.findAllByRole('button', { name: 'Customize list' }))[index]);
  return screen.getAllByRole('dialog', { name: 'Customize your list' })[index];
};
const chooseView = async (name: 'By shop' | 'By category') => {
  const sheet = await openCustomize();
  fireEvent.click(within(sheet).getByRole('button', { name }));
  return sheet;
};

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
    const anyShop = within(sheet).getByRole('region', { name: 'Any shop' });
    fireEvent.click(within(anyShop).getByRole('button', { name: 'fish' }));
    const menu = within(sheet).getByRole('menu', { name: 'Move fish to' });
    const checked = within(menu).getByRole('menuitemradio', { name: 'Any shop' });
    expect(checked.getAttribute('aria-checked')).toBe('true');
    // Opening the menu moves focus to the checked shop.
    expect(document.activeElement).toBe(checked);

    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement)) throw new Error('Focus is not on a menu item');
    fireEvent.keyDown(focused, { key: 'Escape' });

    expect(within(sheet).queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Customize your list' })).toBeTruthy();
    // Focus goes back to the chip that opened the menu.
    expect(document.activeElement).toBe(within(anyShop).getByRole('button', { name: 'fish' }));
  });

  it('closes the Move menu with Escape when focus is on the chip, without closing the sheet', async () => {
    await setup();
    const sheet = await openShopsTab();
    const chip = within(within(sheet).getByRole('region', { name: 'Any shop' })).getByRole('button', { name: 'fish' });
    fireEvent.click(chip);
    expect(within(sheet).getByRole('menu', { name: 'Move fish to' })).toBeTruthy();

    fireEvent.keyDown(chip, { key: 'Escape' });

    expect(within(sheet).queryByRole('menu')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Customize your list' })).toBeTruthy();
    expect(document.activeElement).toBe(chip);
  });

  it('moves focus through the Move menu with ArrowDown and ArrowUp, wrapping at both ends', async () => {
    await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    await within(sheet).findByRole('region', { name: 'Conad' });
    fireEvent.click(within(within(sheet).getByRole('region', { name: 'Any shop' })).getByRole('button', { name: 'fish' }));
    const menu = within(sheet).getByRole('menu', { name: 'Move fish to' });
    const conad = within(menu).getByRole('menuitemradio', { name: 'Conad' });
    const anyShop = within(menu).getByRole('menuitemradio', { name: 'Any shop' });
    expect(document.activeElement).toBe(anyShop);

    fireEvent.keyDown(anyShop, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(conad);
    fireEvent.keyDown(conad, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(anyShop);
    fireEvent.keyDown(anyShop, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(conad);
    fireEvent.keyDown(conad, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(anyShop);
    expect(within(sheet).getByRole('menu', { name: 'Move fish to' })).toBeTruthy();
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

  it('cancels a rename with Escape: the name stays, nothing is saved, and the sheet stays open', async () => {
    const { shops } = await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    const rename = vi.spyOn(shops, 'renameShop');
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Rename Conad' }));
    const input = within(sheet).getByRole('textbox', { name: 'Shop name' });
    fireEvent.change(input, { target: { value: 'Conad City' } });

    fireEvent.keyDown(input, { key: 'Escape' });

    expect(within(sheet).queryByRole('textbox', { name: 'Shop name' })).toBeNull();
    expect(within(sheet).getByRole('region', { name: 'Conad' })).toBeTruthy();
    expect(rename).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Customize your list' })).toBeTruthy();
  });

  it('commits a rename when the input loses focus', async () => {
    const { shops } = await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    const rename = vi.spyOn(shops, 'renameShop');
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Rename Conad' }));
    const input = within(sheet).getByRole('textbox', { name: 'Shop name' });
    fireEvent.change(input, { target: { value: 'Conad City' } });

    fireEvent.blur(input);

    expect(await within(sheet).findByRole('region', { name: 'Conad City' })).toBeTruthy();
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('saves a rename once when Enter is followed by blur', async () => {
    const { shops } = await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    const rename = vi.spyOn(shops, 'renameShop');
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Rename Conad' }));
    const input = within(sheet).getByRole('textbox', { name: 'Shop name' });
    fireEvent.change(input, { target: { value: 'Conad City' } });

    fireEvent.keyDown(input, { key: 'Enter' });
    fireEvent.blur(input);

    expect(await within(sheet).findByRole('region', { name: 'Conad City' })).toBeTruthy();
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('saves a rename once when blur and Enter both reach the input', async () => {
    const { shops } = await setup();
    const sheet = await openShopsTab();
    addShop(sheet, 'Conad');
    const rename = vi.spyOn(shops, 'renameShop');
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Rename Conad' }));
    const input = within(sheet).getByRole('textbox', { name: 'Shop name' });
    fireEvent.change(input, { target: { value: 'Conad City' } });
    // Blur arrives while the input is still mounted, before the Enter handler runs.
    input.addEventListener('keydown', () => fireEvent.blur(input), { once: true });

    fireEvent.keyDown(input, { key: 'Enter' });

    expect(await within(sheet).findByRole('region', { name: 'Conad City' })).toBeTruthy();
    expect(rename).toHaveBeenCalledTimes(1);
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
    const sheet = await openCustomize();
    expect(within(sheet).queryByRole('group', { name: 'Group the list' })).toBeNull();

    await shops.addShop(HID, 'Conad');

    expect(await within(sheet).findByRole('group', { name: 'Group the list' })).toBeTruthy();
    expect(within(sheet).getByText('Show the list')).toBeTruthy();
    expect(within(sheet).getByRole('button', { name: 'By category' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('group', { name: 'Group the list' })).toHaveLength(1);
  });

  it('groups the list under shop banners with item counts, Any shop last, and remembers the choice per person', async () => {
    const { shops, preferences } = await setup(['milk', 'cheese', 'bread']);
    const conad = await shops.addShop(HID, 'Conad');
    await shops.assignCategory(HID, 'dairy', conad);

    const sheet = await chooseView('By shop');

    const banners = await screen.findAllByRole('heading', { name: /items?$/ });
    expect(banners.map((b) => b.textContent)).toEqual(['Conad2 items', 'Any shop1 item']);
    expect(within(sheet).getByRole('button', { name: 'By shop' }).getAttribute('aria-pressed')).toBe('true');
    expect(viewOf(preferences, 'alice')).toBe('shop');
    expect(viewOf(preferences, 'bob')).toBe('category');
  });

  it('shows shops and assignments made by another household member live', async () => {
    const { shops, renderFor } = await setup(['milk']);
    render(renderFor('carol'));
    await openCustomize(0);
    await openCustomize(1);
    const conad = await shops.addShop(HID, 'Conad');
    await shops.assignCategory(HID, 'dairy', conad);

    await waitFor(() => expect(screen.getAllByRole('group', { name: 'Group the list' })).toHaveLength(2));
  });
});

describe('By shop view save failure', () => {
  it('tells the person when their list view cannot be saved', async () => {
    const backend = createMemoryDataBackend();
    const groceries = createGroceryService(backend.groceries);
    const preferences = createPreferenceService({
      ...backend.preferences,
      saveListView: () => Promise.reject(new Error('offline')),
    });
    const shops = createShopService(backend.shops);
    await groceries.addItem(HID, 'alice', 'milk');
    await shops.addShop(HID, 'Conad');
    render(<GroceryList householdId={HID} uid="alice" service={groceries} preferences={preferences} shops={shops} />);

    await chooseView('By shop');

    expect((await screen.findByRole('alert')).textContent).toBe('Your choice could not be saved. Please try again.');
  });
});

describe('Customize tabs', () => {
  it('links each tab to its panel and switches tabs with the arrow keys', async () => {
    await setup();
    fireEvent.click(await screen.findByRole('button', { name: 'Customize list' }));
    const sheet = screen.getByRole('dialog', { name: 'Customize your list' });
    const orderTab = within(sheet).getByRole('tab', { name: 'Order' });
    const shopsTab = within(sheet).getByRole('tab', { name: 'Shops' });

    const orderPanel = within(sheet).getByRole('tabpanel', { name: 'Order' });
    expect(orderTab.getAttribute('aria-controls')).toBe(orderPanel.id);
    expect(orderPanel.getAttribute('aria-labelledby')).toBe(orderTab.id);

    fireEvent.keyDown(orderTab, { key: 'ArrowRight' });

    expect(shopsTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(shopsTab);
    const shopsPanel = within(sheet).getByRole('tabpanel', { name: 'Shops' });
    expect(shopsTab.getAttribute('aria-controls')).toBe(shopsPanel.id);
    expect(shopsPanel.getAttribute('aria-labelledby')).toBe(shopsTab.id);

    fireEvent.keyDown(shopsTab, { key: 'ArrowLeft' });

    expect(orderTab.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(orderTab);
  });
});
