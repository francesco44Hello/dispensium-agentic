'use client';

import { useEffect, useState } from 'react';
import type { PreferenceService } from '../services/preferenceService';
import type { ListView } from '../types/shop';

type Snapshot = { uid: string; view: ListView };

// The person's own choice of By category or By shop. Defaults to By category.
export function useListView(uid: string, service: PreferenceService) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);

  useEffect(() => service.subscribeToListView(uid, (view) => setSnapshot({ uid, view })), [uid, service]);

  return {
    view: snapshot?.uid === uid ? snapshot.view : 'category',
    setView: (view: ListView) => service.saveListView(uid, view).catch(() => undefined),
  };
}
