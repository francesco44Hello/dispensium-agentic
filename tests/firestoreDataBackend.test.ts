import { describe, it, expect, vi, beforeEach } from 'vitest';

const fx = vi.hoisted(() => ({
  getDoc: vi.fn(),
  setDoc: vi.fn(),
  runTransaction: vi.fn(),
  deleteDoc: vi.fn(),
  writeBatch: vi.fn(),
  serverTimestamp: { __sentinel: 'server-timestamp' },
  deleteField: { __sentinel: 'delete-field' },
}));

vi.mock('firebase/firestore', () => ({
  getFirestore: () => ({}),
  doc: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  collection: (_db: unknown, ...path: string[]) => ({ path: path.join('/') }),
  getDoc: fx.getDoc,
  setDoc: fx.setDoc,
  serverTimestamp: () => fx.serverTimestamp,
  deleteField: () => fx.deleteField,
  addDoc: vi.fn(),
  deleteDoc: fx.deleteDoc,
  documentId: vi.fn(),
  getDocs: vi.fn(),
  onSnapshot: vi.fn(),
  orderBy: vi.fn(),
  query: vi.fn(),
  runTransaction: fx.runTransaction,
  updateDoc: vi.fn(),
  where: vi.fn(),
  writeBatch: fx.writeBatch,
}));
vi.mock('firebase/storage', () => ({
  deleteObject: vi.fn(),
  getBytes: vi.fn(),
  getStorage: vi.fn(),
  ref: vi.fn(),
  uploadBytes: vi.fn(),
}));
vi.mock('../services/firebaseApp', () => ({ getFirebaseApp: () => ({}) }));

import { createFirestoreDataBackend } from '../services/dataBackends/firestoreDataBackend';

type Snap = { exists: () => boolean; data: () => unknown };
const snapWith = (data: unknown): Snap => ({ exists: () => true, data: () => data });

beforeEach(() => {
  fx.getDoc.mockReset();
  fx.setDoc.mockReset();
  fx.runTransaction.mockReset();
  fx.deleteDoc.mockReset();
});

describe('createInvite (Firestore)', () => {
  it('writes createdAt as a server timestamp so the rules can check it against request.time', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ role: 'owner' }));
    const expiresAt = new Date('2026-10-29T10:00:00Z');
    await createFirestoreDataBackend().households.createInvite('hh-1', 'alice', {
      code: 'ABCD2345',
      householdId: 'hh-1',
      createdBy: 'alice',
      inviterName: 'Alice',
      createdAt: new Date('2026-10-22T10:00:00Z'),
      expiresAt,
    });

    expect(fx.setDoc).toHaveBeenCalledTimes(1);
    const data = fx.setDoc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(data.createdAt).toBe(fx.serverTimestamp);
    expect(data).toMatchObject({ householdId: 'hh-1', createdBy: 'alice', expiresAt });
  });
});

describe('getCategoryMap (Firestore)', () => {
  it('returns a well-formed map', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ map: { fruits: ['apple'] } }));
    expect(await createFirestoreDataBackend().groceries.getCategoryMap('hh-1')).toEqual({ fruits: ['apple'] });
  });

  it('treats a malformed stored map as missing instead of trusting it', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ map: { fruits: 'apple' } }));
    expect(await createFirestoreDataBackend().groceries.getCategoryMap('hh-1')).toBeNull();
  });
});

type FakeTx = {
  get: (ref: { path: string }) => Promise<Snap>;
  set: (...args: unknown[]) => void;
};

describe('joinWithCode (Firestore)', () => {
  const now = new Date('2026-10-22T10:00:00Z');
  // Firestore timestamps expose toDate(); the backend reads expiry through it.
  const future = { toDate: () => new Date('2099-01-01T00:00:00Z') };
  const missing: Snap = { exists: () => false, data: () => undefined };

  it('refuses an invite with no householdId instead of joining a household called "undefined"', async () => {
    const set = vi.fn();
    const tx: FakeTx = {
      get: async (ref) =>
        ref.path.startsWith('inviteCodes/')
          ? snapWith({ expiresAt: future })
          : missing,
      set,
    };
    fx.runTransaction.mockImplementation((_db: unknown, work: (t: FakeTx) => Promise<unknown>) => work(tx));

    await expect(createFirestoreDataBackend().households.joinWithCode('bob', 'ABCD2345', now, '', '')).rejects.toMatchObject({
      code: 'invalid-invite',
    });
    expect(set).not.toHaveBeenCalled();
  });

  it('refuses an invite whose householdId is not a string', async () => {
    const tx: FakeTx = {
      get: async (ref) =>
        ref.path.startsWith('inviteCodes/')
          ? snapWith({ householdId: { id: 'hh-1' }, expiresAt: future })
          : missing,
      set: vi.fn(),
    };
    fx.runTransaction.mockImplementation((_db: unknown, work: (t: FakeTx) => Promise<unknown>) => work(tx));

    await expect(createFirestoreDataBackend().households.joinWithCode('bob', 'ABCD2345', now, '', '')).rejects.toMatchObject({
      code: 'invalid-invite',
    });
  });
});

describe('shared invite link (Firestore)', () => {
  const now = new Date('2026-10-22T10:00:00Z');
  const future = { toDate: () => new Date('2099-01-01T00:00:00Z') };
  const past = { toDate: () => new Date('2020-01-01T00:00:00Z') };
  const missing: Snap = { exists: () => false, data: () => undefined };
  const invite = (overrides: Partial<Record<string, unknown>> = {}) => ({
    code: 'ABCD2345',
    householdId: 'hh-1',
    createdBy: 'alice',
    inviterName: 'Alice',
    createdAt: now,
    expiresAt: new Date('2026-10-29T10:00:00Z'),
    ...overrides,
  });

  it('refuses to create an invite for a member who is not the owner', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ role: 'member' }));
    await expect(createFirestoreDataBackend().households.createInvite('hh-1', 'bob', invite({ createdBy: 'bob' }))).rejects.toMatchObject({
      code: 'not-owner',
    });
    expect(fx.setDoc).not.toHaveBeenCalled();
  });

  it('writes the inviter name on the invite', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ role: 'owner' }));
    await createFirestoreDataBackend().households.createInvite('hh-1', 'alice', invite());
    const data = fx.setDoc.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(data.inviterName).toBe('Alice');
  });

  it('previews a valid invite with the code and inviter name', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ householdId: 'hh-1', inviterName: 'Alice', expiresAt: future }));
    await expect(createFirestoreDataBackend().households.previewInvite('ABCD2345', now)).resolves.toEqual({
      code: 'ABCD2345',
      inviterName: 'Alice',
    });
  });

  it('refuses to preview an expired or missing invite', async () => {
    const backend = createFirestoreDataBackend().households;
    fx.getDoc.mockResolvedValueOnce(snapWith({ householdId: 'hh-1', inviterName: 'Alice', expiresAt: past }));
    await expect(backend.previewInvite('ABCD2345', now)).rejects.toMatchObject({ code: 'expired-invite' });
    fx.getDoc.mockResolvedValueOnce(missing);
    await expect(backend.previewInvite('ABCD2345', now)).rejects.toMatchObject({ code: 'invalid-invite' });
  });

  it('removes a member through the members collection when the caller is the owner', async () => {
    const batch = { delete: vi.fn(), set: vi.fn(), commit: vi.fn(async () => undefined) };
    fx.writeBatch.mockReturnValue(batch);
    // The owner (alice) is checked first, then the member being removed (bob).
    fx.getDoc.mockImplementation(async (ref: { path: string }) =>
      ref.path === 'households/hh-1/members/alice' ? snapWith({ role: 'owner' }) : snapWith({ role: 'member', displayName: 'Bob' }),
    );
    await createFirestoreDataBackend().households.removeMember('hh-1', 'alice', 'bob');
    expect(batch.delete).toHaveBeenCalledWith({ path: 'households/hh-1/members/bob' });
    expect(batch.set).toHaveBeenCalledWith({ path: 'households/hh-1/removed/bob' }, { removedAt: fx.serverTimestamp, displayName: 'Bob' });
    expect(batch.commit).toHaveBeenCalled();
  });

  it('starts a new household for a user removed from their active one', async () => {
    const set = vi.fn();
    const tx: FakeTx = {
      get: async (ref) => (ref.path === 'users/alice' ? snapWith({ activeHouseholdId: 'hh-old' }) : missing),
      set,
    };
    fx.runTransaction.mockImplementation((_db: unknown, work: (t: FakeTx) => Promise<unknown>) => work(tx));

    const hid = await createFirestoreDataBackend().households.ensureDefaultHousehold('alice', 'Alice', '');
    expect(hid).not.toBe('hh-old');
    expect(set).toHaveBeenCalled();
  });

  it('keeps the active household while the user is still a member of it', async () => {
    const set = vi.fn();
    const tx: FakeTx = {
      get: async (ref) => (ref.path === 'users/alice' ? snapWith({ activeHouseholdId: 'hh-old' }) : snapWith({ role: 'member' })),
      set,
    };
    fx.runTransaction.mockImplementation((_db: unknown, work: (t: FakeTx) => Promise<unknown>) => work(tx));

    await expect(createFirestoreDataBackend().households.ensureDefaultHousehold('alice', 'Alice', '')).resolves.toBe('hh-old');
    expect(set).not.toHaveBeenCalled();
  });
});

describe('removed members and expired links (Firestore)', () => {
  const now = new Date('2026-10-22T10:00:00Z');
  const future = { toDate: () => new Date('2099-01-01T00:00:00Z') };
  const inviteData = { householdId: 'hh-1', inviterName: 'Alice', expiresAt: future };
  const missing: Snap = { exists: () => false, data: () => undefined };

  it('refuses to join with a link when the owner removed this person', async () => {
    const set = vi.fn();
    const tx: FakeTx = {
      get: async (ref) => {
        if (ref.path === 'inviteCodes/ABCD2345') return snapWith(inviteData);
        if (ref.path === 'households/hh-1/removed/bob') return snapWith({ removedAt: now });
        return missing;
      },
      set,
    };
    fx.runTransaction.mockImplementation((_db: unknown, work: (t: FakeTx) => Promise<unknown>) => work(tx));

    await expect(createFirestoreDataBackend().households.joinWithCode('bob', 'ABCD2345', now, '', '')).rejects.toMatchObject({
      code: 'removed',
    });
    expect(set).not.toHaveBeenCalled();
  });

  it('reports a link the rules refuse (expired) as not valid', async () => {
    fx.getDoc.mockRejectedValueOnce({ code: 'permission-denied' });
    await expect(createFirestoreDataBackend().households.previewInvite('ABCD2345', now)).rejects.toMatchObject({
      code: 'invalid-invite',
    });
  });
});

describe('joinWithCode refused read (Firestore)', () => {
  it('reports a link the rules refuse as not valid', async () => {
    const tx: FakeTx = {
      get: async () => {
        throw { code: 'permission-denied' };
      },
      set: vi.fn(),
    };
    fx.runTransaction.mockImplementation((_db: unknown, work: (t: FakeTx) => Promise<unknown>) => work(tx));

    await expect(
      createFirestoreDataBackend().households.joinWithCode('bob', 'ABCD2345', new Date('2026-10-22T10:00:00Z'), '', ''),
    ).rejects.toMatchObject({ code: 'invalid-invite' });
  });
});

describe('adding a removed member back (Firestore)', () => {
  it('clears the removal record when the caller is the owner', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ role: 'owner' }));
    await createFirestoreDataBackend().households.readmitMember('hh-1', 'alice', 'bob');
    expect(fx.deleteDoc).toHaveBeenCalledWith({ path: 'households/hh-1/removed/bob' });
  });

  it('refuses when the caller is not the owner, and clears nothing', async () => {
    fx.getDoc.mockResolvedValue(snapWith({ role: 'member' }));
    await expect(createFirestoreDataBackend().households.readmitMember('hh-1', 'carol', 'bob')).rejects.toMatchObject({
      code: 'not-owner',
    });
    expect(fx.deleteDoc).not.toHaveBeenCalled();
  });
});

describe('subscribeToRemovedMembers (Firestore)', () => {
  it('reports an empty list when the owner cannot read the removal records', async () => {
    const { onSnapshot } = await import('firebase/firestore');
    vi.mocked(onSnapshot).mockImplementationOnce(((_ref: unknown, _next: unknown, error: (err: unknown) => void) => {
      error(new Error('permission-denied'));
      return () => undefined;
    }) as never);
    const listener = vi.fn();

    createFirestoreDataBackend().households.subscribeToRemovedMembers('hh-1', listener);

    expect(listener).toHaveBeenCalledWith([]);
  });
});

describe('category order (Firestore)', () => {
  it('saves the order on the user document, merged with its other fields', async () => {
    await createFirestoreDataBackend().preferences.saveCategoryOrder('alice', ['dairy', 'fruits']);
    expect(fx.setDoc).toHaveBeenCalledWith({ path: 'users/alice' }, { categoryOrder: ['dairy', 'fruits'] }, { merge: true });
  });

  it('reads the order from the user document, keeping only strings', async () => {
    const { onSnapshot } = await import('firebase/firestore');
    vi.mocked(onSnapshot).mockImplementationOnce(((ref: { path: string }, next: (snap: Snap) => void) => {
      expect(ref.path).toBe('users/alice');
      next(snapWith({ activeHouseholdId: 'hh-1', categoryOrder: ['dairy', 3, 'fish'] }));
      return () => undefined;
    }) as never);
    const listener = vi.fn();

    createFirestoreDataBackend().preferences.subscribeToCategoryOrder('alice', listener);

    expect(listener).toHaveBeenCalledWith(['dairy', 'fish']);
  });

  it('reports an empty order when the user cannot read their preferences', async () => {
    const { onSnapshot } = await import('firebase/firestore');
    vi.mocked(onSnapshot).mockImplementationOnce(((_ref: unknown, _next: unknown, error: (err: unknown) => void) => {
      error(new Error('permission-denied'));
      return () => undefined;
    }) as never);
    const listener = vi.fn();

    createFirestoreDataBackend().preferences.subscribeToCategoryOrder('alice', listener);

    expect(listener).toHaveBeenCalledWith([]);
  });

  it('reports an empty order when none is saved', async () => {
    const { onSnapshot } = await import('firebase/firestore');
    vi.mocked(onSnapshot).mockImplementationOnce(((_ref: unknown, next: (snap: Snap) => void) => {
      next(snapWith(undefined));
      return () => undefined;
    }) as never);
    const listener = vi.fn();

    createFirestoreDataBackend().preferences.subscribeToCategoryOrder('alice', listener);

    expect(listener).toHaveBeenCalledWith([]);
  });
});

describe('shops (Firestore)', () => {
  it('saves a category assignment as a merged map field, and clears it with deleteField', async () => {
    const backend = createFirestoreDataBackend().shops;
    await backend.assignCategory('hh-1', 'dairy', 'conad');
    expect(fx.setDoc).toHaveBeenCalledWith(
      { path: 'households/hh-1/configuration/shopAssignments' },
      { map: { dairy: 'conad' } },
      { merge: true },
    );
    await backend.assignCategory('hh-1', 'dairy', null);
    expect(fx.setDoc).toHaveBeenLastCalledWith(
      { path: 'households/hh-1/configuration/shopAssignments' },
      { map: { dairy: fx.deleteField } },
      { merge: true },
    );
  });

  it('deletes a shop and unassigns only its categories in one batch', async () => {
    const batch = { delete: vi.fn(), set: vi.fn(), commit: vi.fn().mockResolvedValue(undefined) };
    fx.writeBatch.mockReturnValue(batch);
    fx.getDoc.mockResolvedValue(snapWith({ map: { dairy: 'conad', fruits: 'conad', household: 'casa' } }));

    await createFirestoreDataBackend().shops.deleteShop('hh-1', 'conad');

    expect(batch.delete).toHaveBeenCalledWith({ path: 'households/hh-1/shops/conad' });
    expect(batch.set).toHaveBeenCalledWith(
      { path: 'households/hh-1/configuration/shopAssignments' },
      { map: { dairy: fx.deleteField, fruits: fx.deleteField } },
      { merge: true },
    );
    expect(batch.commit).toHaveBeenCalled();
  });

  it('reads shops with a name and creation time, and an empty list when it cannot read them', async () => {
    const { onSnapshot } = await import('firebase/firestore');
    vi.mocked(onSnapshot).mockImplementationOnce(((_ref: unknown, next: (snap: unknown) => void) => {
      next({ docs: [{ id: 'conad', data: () => ({ name: 'Conad', createdAt: { toDate: () => new Date(5) } }) }] });
      return () => undefined;
    }) as never);
    const listener = vi.fn();
    createFirestoreDataBackend().shops.subscribeToShops('hh-1', listener);
    expect(listener).toHaveBeenCalledWith([{ id: 'conad', name: 'Conad', createdAt: new Date(5) }]);

    vi.mocked(onSnapshot).mockImplementationOnce(((_ref: unknown, _next: unknown, error: (err: unknown) => void) => {
      error(new Error('permission-denied'));
      return () => undefined;
    }) as never);
    const failed = vi.fn();
    createFirestoreDataBackend().shops.subscribeToShops('hh-1', failed);
    expect(failed).toHaveBeenCalledWith([]);
  });

  it('saves the list view on the user document, merged', async () => {
    await createFirestoreDataBackend().preferences.saveListView('alice', 'shop');
    expect(fx.setDoc).toHaveBeenCalledWith({ path: 'users/alice' }, { listView: 'shop' }, { merge: true });
  });
});
