// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { GroceryList } from '../components/groceries/GroceryList';
import { createGroceryService } from '../services/groceryService';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import type { LearnedCategories } from '../types/category';
import type { GroceryItem } from '../types/grocery';

const HID = 'hh-1';
const CATEGORIES = ['fruits', 'vegetables', 'dairy', 'meat', 'fish', 'bakery', 'pantry', 'snacks', 'drinks', 'household', 'other'];

afterEach(cleanup);

async function setup(names: string[]) {
  const backend = createMemoryDataBackend();
  const groceries = createGroceryService(backend.groceries);
  const shops = createShopService(backend.shops);
  for (const name of names) await groceries.addItem(HID, 'alice', name);
  render(
    <GroceryList
      householdId={HID}
      uid="alice"
      service={groceries}
      preferences={createPreferenceService(backend.preferences)}
      shops={shops}
    />,
  );
  await screen.findByRole('heading', { name: "What's missing?" });
  const learned = () => {
    let value: LearnedCategories = {};
    groceries.subscribeToLearnedCategories(HID, (next) => {
      value = next;
    })();
    return value;
  };
  const items = () => {
    let value: GroceryItem[] = [];
    groceries.subscribeToGroceries(HID, (next) => {
      value = next;
    })();
    return value;
  };
  return { groceries, shops, learned, items };
}

// The category section that holds an item, by its heading.
const groupOf = (itemName: string) => screen.getByText(itemName).closest('section')?.querySelector('h2')?.textContent;

const openChoose = async (name: string) => {
  fireEvent.click(await screen.findByRole('button', { name: `Choose a category for ${name}` }));
  return screen.getByRole('dialog', { name: `Where does ${name} go?` });
};

describe('moving an item to another category', () => {
  it('shows Choose on items in Other and a move button on every other item', async () => {
    await setup(['Fairy', 'Latte']);
    expect(screen.getByRole('button', { name: 'Choose a category for Fairy' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move Fairy to another category' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move Latte to another category' })).toBeInTheDocument();
    expect(screen.getByText(/Choose once and the whole household remembers/)).toBeInTheDocument();
  });

  it('opens a sheet with every category, the current one pressed, and Remember ticked', async () => {
    await setup(['Fairy']);
    const sheet = await openChoose('Fairy');
    for (const category of CATEGORIES) {
      expect(within(sheet).getByRole('button', { name: new RegExp(`^${category}`) })).toHaveAttribute(
        'aria-pressed',
        String(category === 'other'),
      );
    }
    expect(within(sheet).getByRole('checkbox', { name: /Remember for the household/ })).toBeChecked();
  });

  it('moves the item with one tap, remembers it and says so', async () => {
    const { learned } = await setup(['Fairy']);
    const sheet = await openChoose('Fairy');
    fireEvent.click(within(sheet).getByRole('button', { name: /^household/ }));
    await waitFor(() => expect(groupOf('Fairy')).toBe('household'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Fairy now goes to household');
    expect(learned()).toEqual({ fairy: 'household' });
  });

  it('shows the new category icon in the toast', async () => {
    await setup(['Fairy']);
    fireEvent.click(within(await openChoose('Fairy')).getByRole('button', { name: /^household/ }));
    const toast = await screen.findByRole('status');
    expect(toast.querySelector('use')?.getAttribute('href')).toBe('/icons/sprite.svg#cat-household');
  });

  it('moves focus to Undo after a move, because the opener leaves the list', async () => {
    await setup(['Fairy']);
    fireEvent.click(within(await openChoose('Fairy')).getByRole('button', { name: /^household/ }));
    const undo = await screen.findByRole('button', { name: 'Undo' });
    await waitFor(() => expect(document.activeElement).toBe(undo));
  });

  it('Undo puts the item back and forgets the name', async () => {
    const { learned } = await setup(['Fairy']);
    fireEvent.click(within(await openChoose('Fairy')).getByRole('button', { name: /^household/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(groupOf('Fairy')).toBe('other'));
    expect(learned()).toEqual({});
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('moves only this item when Remember is unticked', async () => {
    const { learned } = await setup(['Unobtainium']);
    const sheet = await openChoose('Unobtainium');
    fireEvent.click(within(sheet).getByRole('checkbox', { name: /Remember for the household/ }));
    fireEvent.click(within(sheet).getByRole('button', { name: /^household/ }));
    await waitFor(() => expect(groupOf('Unobtainium')).toBe('household'));
    expect(screen.getByRole('status')).toHaveTextContent('Unobtainium moved to household');
    expect(learned()).toEqual({});
  });

  it('moves an item that is already in a category from its move button', async () => {
    await setup(['Latte']);
    fireEvent.click(screen.getByRole('button', { name: 'Move Latte to another category' }));
    const sheet = screen.getByRole('dialog', { name: 'Where does Latte go?' });
    expect(within(sheet).getByRole('button', { name: /^dairy/ })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(sheet).getByRole('button', { name: /^drinks/ }));
    await waitFor(() => expect(groupOf('Latte')).toBe('drinks'));
  });

  it('never ticks the item when its move button is pressed', async () => {
    const { items } = await setup(['Latte']);
    fireEvent.click(screen.getByRole('button', { name: 'Move Latte to another category' }));
    expect(items()[0]?.completed).toBe(false);
  });

  it('closes with Escape without moving anything', async () => {
    await setup(['Fairy']);
    await openChoose('Fairy');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(groupOf('Fairy')).toBe('other');
  });

  it('shows the shop each category leads to', async () => {
    const { shops } = await setup(['Fairy']);
    const id = await shops.addShop(HID, 'Casa del Detersivo');
    await shops.assignCategory(HID, 'household', id);
    const sheet = await openChoose('Fairy');
    expect(within(sheet).getByRole('button', { name: /^household/ })).toHaveTextContent('Casa del Detersivo');
    expect(within(sheet).getByRole('button', { name: /^fruits/ })).toHaveTextContent('Any shop');
  });
});
