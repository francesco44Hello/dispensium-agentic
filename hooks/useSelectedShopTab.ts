'use client';

import { useCallback, useState } from 'react';

const storageKey = (householdId: string) => `dispensium-shop-tab:${householdId}`;

// Reading or writing can throw (private mode, blocked storage); the choice then lasts only for this visit.
function read(householdId: string): string | null {
  try {
    return window.localStorage.getItem(storageKey(householdId));
  } catch {
    return null;
  }
}

function write(householdId: string, key: string) {
  try {
    window.localStorage.setItem(storageKey(householdId), key);
  } catch {
    // Not remembered; nothing else to do.
  }
}

type Snapshot = { householdId: string; key: string | null };

// The shop chip picked in the By shop view, remembered on this device per household.
export function useSelectedShopTab(householdId: string): [string | null, (key: string) => void] {
  const [snapshot, setSnapshot] = useState<Snapshot>(() => ({ householdId, key: read(householdId) }));

  const select = useCallback(
    (key: string) => {
      write(householdId, key);
      setSnapshot({ householdId, key });
    },
    [householdId],
  );

  // After a household switch, read that household's choice until the person picks again.
  return [snapshot.householdId === householdId ? snapshot.key : read(householdId), select];
}
