// @vitest-environment jsdom
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { ShopTabs } from '../components/groceries/ShopTabs';
import { ALL_TAB, type ShopTab } from '../utils/shopTabs';

type Entry = { isIntersecting: boolean; boundingClientRect: { top: number } };
let notify: ((entries: Entry[]) => void) | null = null;
const disconnect = vi.fn();

beforeEach(() => {
  notify = null;
  disconnect.mockReset();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(callback: (entries: Entry[]) => void) {
        notify = callback;
      }
      observe() {}
      disconnect() {
        disconnect();
      }
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const tabs: ShopTab[] = [{ key: ALL_TAB, shop: null, left: 1, total: 1, sections: [] }];
const renderTabs = () => render(<ShopTabs tabs={tabs} selected={ALL_TAB} panelId="panel" onSelect={() => undefined} />);
const tablist = () => screen.getByRole('tablist', { name: 'Shops' });

describe('stuck chip row', () => {
  it('is not marked stuck at the top of the page', () => {
    renderTabs();
    expect(tablist().getAttribute('data-stuck')).toBe('false');
  });

  it('is marked stuck once the page scrolls past it, and unstuck when it comes back', () => {
    renderTabs();
    act(() => notify?.([{ isIntersecting: false, boundingClientRect: { top: -1 } }]));
    expect(tablist().getAttribute('data-stuck')).toBe('true');
    act(() => notify?.([{ isIntersecting: true, boundingClientRect: { top: 120 } }]));
    expect(tablist().getAttribute('data-stuck')).toBe('false');
  });

  it('is not marked stuck when it is out of view below the screen', () => {
    renderTabs();
    act(() => notify?.([{ isIntersecting: false, boundingClientRect: { top: 2000 } }]));
    expect(tablist().getAttribute('data-stuck')).toBe('false');
  });

  it('stops watching when it goes away', () => {
    const view = renderTabs();
    view.unmount();
    expect(disconnect).toHaveBeenCalled();
  });

  it('still renders where IntersectionObserver does not exist', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    renderTabs();
    expect(tablist().getAttribute('data-stuck')).toBe('false');
  });
});
