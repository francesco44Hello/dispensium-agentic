// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSelectedShopTab } from '../hooks/useSelectedShopTab';

afterEach(() => {
  window.localStorage.clear();
  vi.restoreAllMocks();
});

describe('useSelectedShopTab', () => {
  it('starts with nothing remembered, then remembers the choice per household on this device', () => {
    const { result, rerender } = renderHook(({ hid }) => useSelectedShopTab(hid), { initialProps: { hid: 'hh-1' } });
    expect(result.current[0]).toBeNull();

    act(() => result.current[1]('shop:casa'));
    expect(result.current[0]).toBe('shop:casa');

    const again = renderHook(() => useSelectedShopTab('hh-1'));
    expect(again.result.current[0]).toBe('shop:casa');

    rerender({ hid: 'hh-2' });
    expect(result.current[0]).toBeNull();
  });

  it('still works when storage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useSelectedShopTab('hh-1'));
    expect(result.current[0]).toBeNull();
    act(() => result.current[1]('shop:conad'));
    expect(result.current[0]).toBe('shop:conad');
  });
});
