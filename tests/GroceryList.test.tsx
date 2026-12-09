// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, waitFor, within } from '@testing-library/react';
import { GroceryList } from '../components/groceries/GroceryList';
import { createGroceryService, type GroceryService } from '../services/groceryService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';

const memoryPreferences = () => createPreferenceService(createMemoryDataBackend().preferences);
const memoryShops = () => createShopService(createMemoryDataBackend().shops);

const HID = 'hh-1';

afterEach(() => {
  cleanup();
});

function renderList(service = createGroceryService(createMemoryDataBackend().groceries)) {
  render(<GroceryList householdId={HID} uid="alice" service={service} preferences={memoryPreferences()} shops={memoryShops()} />);
  return service;
}

const addItem = async (name: string) => {
  fireEvent.change(screen.getByPlaceholderText(/add a grocery item/i), { target: { value: name } });
  fireEvent.click(screen.getByRole('button', { name: /add item/i }));
};

describe('GroceryList', () => {
  it('shows the empty state for a new list', async () => {
    renderList();
    expect(await screen.findByText('Your list is empty.')).toBeTruthy();
  });

  it('adds an item and groups it under its category', async () => {
    renderList();
    await addItem('Whole milk');
    expect(await screen.findByRole('checkbox', { name: 'Whole milk' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: /dairy/ })).toBeTruthy();
  });

  it('marks an item completed when its checkbox is clicked', async () => {
    renderList();
    await addItem('apple');
    const checkbox = (await screen.findByRole('checkbox', { name: 'apple' })) as HTMLInputElement;
    fireEvent.click(checkbox);
    await waitFor(() => expect(checkbox.checked).toBe(true));
  });

  it('moves a ticked item into In the basket, and Clear removes it', async () => {
    renderList();
    await addItem('apple');
    await addItem('milk');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));

    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });
    expect(within(basket).getByRole('checkbox', { name: 'apple' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /fruits/ })).toBeNull();

    fireEvent.click(within(basket).getByRole('button', { name: 'Clear the basket' }));

    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'apple' })).toBeNull());
    expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'milk' })).toBeTruthy();
  });

  it('puts an unticked item back in its category', async () => {
    renderList();
    await addItem('apple');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));
    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });

    fireEvent.click(within(basket).getByRole('checkbox', { name: 'apple' }));

    await waitFor(() => expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull());
    expect(screen.getByRole('heading', { name: /fruits/ })).toBeTruthy();
  });

  it('keeps focus on the item when it moves into the basket', async () => {
    renderList();
    await addItem('apple');
    await addItem('milk');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));

    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });
    await waitFor(() => expect(document.activeElement).toBe(within(basket).getByRole('checkbox', { name: 'apple' })));
  });

  it('keeps focus on the item when it goes back to its category', async () => {
    renderList();
    await addItem('apple');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));
    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });

    fireEvent.click(within(basket).getByRole('checkbox', { name: 'apple' }));

    await waitFor(() => expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('checkbox', { name: 'apple' })));
  });

  it('moves focus to the list heading after Clear', async () => {
    renderList();
    await addItem('apple');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));
    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });

    fireEvent.click(within(basket).getByRole('button', { name: 'Clear the basket' }));

    await waitFor(() => expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull());
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: "What's missing?" }));
  });

  it('focuses the list heading without scrolling after Clear', async () => {
    renderList();
    await addItem('apple');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));
    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');

    fireEvent.click(within(basket).getByRole('button', { name: 'Clear the basket' }));

    const heading = screen.getByRole('heading', { name: "What's missing?" });
    await waitFor(() => expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull());
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(focusSpy.mock.contexts).toContain(heading);
    focusSpy.mockRestore();
  });

  // A save that is still in flight: the returned release lets it land when the test chooses.
  function delayedSaveService() {
    const base = createGroceryService(createMemoryDataBackend().groceries);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const service: GroceryService = {
      ...base,
      setCompleted: async (householdId, id, completed) => {
        await gate;
        return base.setCompleted(householdId, id, completed);
      },
    };
    return { service, base, release };
  }

  it('keeps the pending focus through another member change that lands before the tick', async () => {
    const { service, base, release } = delayedSaveService();
    renderList(service);
    await addItem('apple');
    await addItem('milk');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));

    // Bob adds an unrelated item while Alice's tick is still waiting to save.
    await base.addItem(HID, 'bob', 'pear');
    await screen.findByRole('checkbox', { name: 'pear' });
    release();

    const basket = await screen.findByRole('region', { name: 'In the basket · 1' });
    await waitFor(() => expect(document.activeElement).toBe(within(basket).getByRole('checkbox', { name: 'apple' })));
  });

  it('does not move focus after a failed save, even when an unrelated change arrives later', async () => {
    const base = createGroceryService(createMemoryDataBackend().groceries);
    let fail: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      fail = resolve;
    });
    const service: GroceryService = {
      ...base,
      setCompleted: async () => {
        await gate;
        throw new Error('save failed');
      },
    };
    renderList(service);
    await addItem('apple');
    await addItem('milk');
    const typing = screen.getByPlaceholderText(/add a grocery item/i);
    typing.focus();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'apple' }));

    await base.addItem(HID, 'bob', 'pear');
    await screen.findByRole('checkbox', { name: 'pear' });
    fail();
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'apple' })).toBeTruthy());

    await base.addItem(HID, 'bob', 'plum');
    await screen.findByRole('checkbox', { name: 'plum' });
    expect(document.activeElement).toBe(typing);
    expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull();
  });

  it('toggles an item when its name is clicked', async () => {
    renderList();
    await addItem('apple');
    const checkbox = (await screen.findByRole('checkbox', { name: 'apple' })) as HTMLInputElement;
    fireEvent.click(screen.getByText('apple'));
    await waitFor(() => expect(checkbox.checked).toBe(true));
  });

  it('has no basket and no Grocery completed button until something is ticked', async () => {
    renderList();
    await addItem('apple');
    await screen.findByRole('checkbox', { name: 'apple' });
    expect(screen.queryByRole('region', { name: /In the basket/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /grocery completed/i })).toBeNull();
  });

  it('puts the add box in its own labelled form, so it can sit by the thumb', async () => {
    renderList();
    const form = await screen.findByRole('form', { name: 'Add to the list' });
    expect(within(form).getByPlaceholderText(/add a grocery item/i)).toBeTruthy();
    expect(within(form).getByRole('button', { name: /add item/i })).toBeTruthy();
  });

  it('shows a validation message when the name contains only blocked characters', async () => {
    renderList();
    await addItem('<>{}');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toMatch(/valid item name/i);
  });

  it('shows live updates from another list on the same household', async () => {
    const service = createGroceryService(createMemoryDataBackend().groceries);
    render(
      <>
        <GroceryList householdId={HID} uid="alice" service={service} preferences={memoryPreferences()} shops={memoryShops()} />
        <GroceryList householdId={HID} uid="bob" service={service} preferences={memoryPreferences()} shops={memoryShops()} />
      </>,
    );
    const [first] = screen.getAllByPlaceholderText(/add a grocery item/i);
    fireEvent.change(first, { target: { value: 'bread' } });
    fireEvent.click(screen.getAllByRole('button', { name: /add item/i })[0]);

    await waitFor(() => expect(screen.getAllByRole('checkbox', { name: 'bread' })).toHaveLength(2));
  });
});
