// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, screen, within, fireEvent } from '@testing-library/react';
import { Basket } from '../components/groceries/Basket';
import { LocaleProvider } from '../components/i18n/LocaleProvider';
import type { GroceryItem } from '../types/grocery';

afterEach(cleanup);

const ticked = (id: string): GroceryItem => ({
  id,
  name: id,
  category: 'fruits',
  completed: true,
  createdAt: new Date(0),
  createdBy: 'alice',
});

function renderBasket(items: GroceryItem[], onToggle = vi.fn(), onClear = vi.fn()) {
  const { container } = render(
    <LocaleProvider>
      <Basket items={items} onToggle={onToggle} onClear={onClear} />
    </LocaleProvider>,
  );
  return { onToggle, onClear, container };
}

describe('Basket', () => {
  it('renders nothing when nothing is ticked', () => {
    const { container } = renderBasket([]);
    expect(screen.queryByRole('region', { name: /In the basket/ })).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('lists the ticked items under "In the basket" with their count', () => {
    renderBasket([ticked('Mele'), ticked('Latte')]);
    const basket = screen.getByRole('region', { name: 'In the basket · 2' });
    expect(within(basket).getByRole('checkbox', { name: 'Mele' })).toBeChecked();
    expect(within(basket).getByRole('checkbox', { name: 'Latte' })).toBeChecked();
  });

  it('has no move button: a ticked item is already bought', () => {
    renderBasket([ticked('Mele')]);
    expect(screen.queryByRole('button', { name: /Move Mele/ })).not.toBeInTheDocument();
  });

  it('clears the basket', () => {
    const { onClear } = renderBasket([ticked('Mele')]);
    fireEvent.click(screen.getByRole('button', { name: 'Clear the basket' }));
    expect(onClear).toHaveBeenCalledTimes(1);
  });

  it('unticking an item sends it back to the list', () => {
    const { onToggle } = renderBasket([ticked('Mele')]);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Mele' }));
    expect(onToggle).toHaveBeenCalledWith('Mele', false);
  });
});
