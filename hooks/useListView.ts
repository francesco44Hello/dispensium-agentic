'use client';

import { useEffect, useState } from 'react';
import type { PreferenceService } from '../services/preferenceService';
import type { ListView } from '../types/shop';

type Snapshot = { uid: string; view: ListView };

// The person's own choice of By category or By shop. Defaults to By category.
// `failed` is true when the last save did not go through, so the list can say so.
export function useListView(uid: string, service: PreferenceService) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => service.subscribeToListView(uid, (view) => setSnapshot({ uid, view })), [uid, service]);

  const setView = async (view: ListView) => {
    setFailed(false);
    try {
      await service.saveListView(uid, view);
    } catch {
      setFailed(true);
    }
  };

  return {
    view: snapshot?.uid === uid ? snapshot.view : 'category',
    failed,
    setView,
  };
}
