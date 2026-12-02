'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PreferenceService } from '../services/preferenceService';
import { resolveCategoryOrder } from '../utils/categoryOrder';

type Snapshot = { uid: string; saved: string[] };

// The person's own category order. `saved` is what they stored (empty = default); `order` always lists every category.
export function useCategoryOrder(uid: string, service: PreferenceService) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => service.subscribeToCategoryOrder(uid, (saved) => setSnapshot({ uid, saved })), [uid, service]);

  const run = useCallback(async (action: () => Promise<void>) => {
    setFailed(false);
    try {
      await action();
    } catch {
      setFailed(true);
    }
  }, []);

  const saved = snapshot?.uid === uid ? snapshot.saved : null;

  return {
    saved,
    order: resolveCategoryOrder(saved),
    failed,
    save: (order: readonly string[]) => run(() => service.saveCategoryOrder(uid, order)),
    reset: () => run(() => service.resetCategoryOrder(uid)),
  };
}
