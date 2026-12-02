'use client';

import { useCallback, useEffect, useState } from 'react';
import { ShopError, type ShopErrorCode, type ShopService } from '../services/shopService';
import type { Shop, ShopAssignments } from '../types/shop';

type Snapshot = { householdId: string; shops: Shop[]; assignments: ShopAssignments };

// The household's shops and which shop each category belongs to, live for every member.
export function useShops(householdId: string, service: ShopService) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<ShopErrorCode | null>(null);

  useEffect(() => {
    const offShops = service.subscribeToShops(householdId, (shops) =>
      setSnapshot((prev) => ({
        householdId,
        shops,
        assignments: prev?.householdId === householdId ? prev.assignments : {},
      })),
    );
    const offAssignments = service.subscribeToShopAssignments(householdId, (assignments) =>
      setSnapshot((prev) => ({
        householdId,
        shops: prev?.householdId === householdId ? prev.shops : [],
        assignments,
      })),
    );
    return () => {
      offShops();
      offAssignments();
    };
  }, [householdId, service]);

  const run = useCallback(async (action: () => Promise<unknown>) => {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof ShopError ? err.code : 'unknown');
    }
  }, []);

  const current = snapshot?.householdId === householdId ? snapshot : null;

  return {
    shops: current?.shops ?? [],
    assignments: current?.assignments ?? {},
    error,
    addShop: (name: string) => run(() => service.addShop(householdId, name)),
    renameShop: (id: string, name: string) => run(() => service.renameShop(householdId, id, name)),
    deleteShop: (id: string) => run(() => service.deleteShop(householdId, id)),
    assignCategory: (category: string, shopId: string | null) =>
      run(() => service.assignCategory(householdId, category, shopId)),
  };
}
