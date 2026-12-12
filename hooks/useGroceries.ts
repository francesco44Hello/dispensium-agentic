'use client';

import { useCallback, useEffect, useState } from 'react';
import { defaultCategoryMap } from '../constants/categories';
import { GroceryError, type GroceryErrorCode, type GroceryService, type MoveUndo } from '../services/groceryService';
import type { CategoryMap, LearnedCategories } from '../types/category';
import type { GroceryItem } from '../types/grocery';

// Shared while learned names are not loaded yet, so the same empty map is returned on every render.
const NO_LEARNED: LearnedCategories = {};

type Snapshot = {
  householdId: string;
  items: GroceryItem[];
  categoryMap: CategoryMap;
};

// Subscriptions are keyed by household, so a switch never shows the previous household's items.
export function useGroceries(householdId: string, uid: string, service: GroceryService) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [error, setError] = useState<GroceryErrorCode | null>(null);
  // Names the household taught the app, keyed by household like the items.
  const [learned, setLearned] = useState<{ householdId: string; map: LearnedCategories } | null>(null);

  useEffect(() => {
    const offItems = service.subscribeToGroceries(householdId, (items) =>
      setSnapshot((prev) => ({
        householdId,
        items,
        categoryMap: prev?.householdId === householdId ? prev.categoryMap : defaultCategoryMap,
      })),
    );
    const offMap = service.subscribeToCategoryMap(householdId, (categoryMap) =>
      setSnapshot((prev) => ({
        householdId,
        items: prev?.householdId === householdId ? prev.items : [],
        categoryMap,
      })),
    );
    const offLearned = service.subscribeToLearnedCategories(householdId, (map) => setLearned({ householdId, map }));
    return () => {
      offItems();
      offMap();
      offLearned();
    };
  }, [householdId, service]);

  // Resolves to true when the action succeeded, so callers can follow up (e.g. "Added to Conad").
  const run = useCallback(async (action: () => Promise<unknown>): Promise<boolean> => {
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err instanceof GroceryError ? err.code : 'unknown');
      return false;
    }
  }, []);

  const current = snapshot?.householdId === householdId ? snapshot : null;
  const learnedMap = learned?.householdId === householdId ? learned.map : NO_LEARNED;

  // Resolves to what Undo needs, or null when the move failed (the error is shown).
  const moveItem = async (item: GroceryItem, category: string, remember: boolean): Promise<MoveUndo | null> => {
    setError(null);
    try {
      return await service.moveItem(householdId, item, category, remember, current?.items ?? [], learnedMap);
    } catch (err) {
      setError(err instanceof GroceryError ? err.code : 'unknown');
      return null;
    }
  };

  return {
    items: current?.items ?? null,
    categoryMap: current?.categoryMap ?? null,
    learned: learnedMap,
    error,
    addItem: (name: string) => run(() => service.addItem(householdId, uid, name)),
    setCompleted: (id: string, completed: boolean) => run(() => service.setCompleted(householdId, id, completed)),
    clearCompleted: () => run(() => service.clearCompleted(householdId)),
    moveItem,
    undoMove: (undo: MoveUndo) => run(() => service.undoMove(householdId, undo)),
  };
}
