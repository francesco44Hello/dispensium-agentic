// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react';
import { GroceryList } from '../components/groceries/GroceryList';
import { LocaleProvider } from '../components/i18n/LocaleProvider';
import { createGroceryService } from '../services/groceryService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import { createPreferenceService } from '../services/preferenceService';
import { createShopService } from '../services/shopService';

afterEach(() => {
  cleanup();
  window.localStorage.clear();
});

beforeEach(() => {
  window.localStorage.setItem('dispensium-locale', 'it');
});

describe('GroceryList in Italian', () => {
  it('shows the list text, the category name and the empty state in Italian', async () => {
    const service = createGroceryService(createMemoryDataBackend().groceries);
    render(
      <LocaleProvider>
        <GroceryList
          householdId="hh-1"
          uid="alice"
          service={service}
          preferences={createPreferenceService(createMemoryDataBackend().preferences)}
          shops={createShopService(createMemoryDataBackend().shops)}
        />
      </LocaleProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Cosa manca?' })).toBeTruthy();
    expect(screen.getByText('La lista è vuota.')).toBeTruthy();
    expect(screen.getByPlaceholderText('Aggiungi un prodotto (es. mela)…')).toBeTruthy();

    fireEvent.change(screen.getByPlaceholderText('Aggiungi un prodotto (es. mela)…'), { target: { value: 'Whole milk' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aggiungi' }));
    expect(await screen.findByRole('heading', { name: /latticini/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Whole milk' }));
    const basket = await screen.findByRole('region', { name: 'Nel carrello · 1' });
    expect(within(basket).getByRole('button', { name: 'Svuota il carrello' }).textContent).toBe('Svuota');
  });

  it('shows the Customize sheet in Italian', async () => {
    const backend = createMemoryDataBackend();
    render(
      <LocaleProvider>
        <GroceryList
          householdId="hh-1"
          uid="alice"
          service={createGroceryService(backend.groceries)}
          preferences={createPreferenceService(backend.preferences)}
          shops={createShopService(backend.shops)}
        />
      </LocaleProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Personalizza la lista' }));
    expect(screen.getByRole('dialog', { name: 'Personalizza la lista' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sposta latticini su' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ripristina ordine predefinito' })).toBeTruthy();
  });
});
