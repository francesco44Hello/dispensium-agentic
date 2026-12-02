import { describe, it, expect } from 'vitest';
import { createShopService, ShopError } from '../services/shopService';
import { createPreferenceService } from '../services/preferenceService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import type { Shop, ShopAssignments, ListView } from '../types/shop';

const HID = 'hh-1';

function setup() {
  const backend = createMemoryDataBackend();
  return { service: createShopService(backend.shops), preferences: createPreferenceService(backend.preferences) };
}

function current<T>(subscribe: (listener: (value: T) => void) => () => void): T {
  let value!: T;
  subscribe((next) => {
    value = next;
  })();
  return value;
}

const shopsOf = (service: ReturnType<typeof setup>['service'], hid = HID) =>
  current<Shop[]>((l) => service.subscribeToShops(hid, l));
const assignmentsOf = (service: ReturnType<typeof setup>['service'], hid = HID) =>
  current<ShopAssignments>((l) => service.subscribeToShopAssignments(hid, l));

describe('shops', () => {
  it('adds a shop with a sanitised, trimmed name', async () => {
    const { service } = setup();
    await service.addShop(HID, '  Casa del <Detersivo> ');
    expect(shopsOf(service).map((s) => s.name)).toEqual(['Casa del Detersivo']);
  });

  it('rejects a blank name or one longer than 40 characters', async () => {
    const { service } = setup();
    await expect(service.addShop(HID, '  <> ')).rejects.toBeInstanceOf(ShopError);
    await expect(service.addShop(HID, 'a'.repeat(41))).rejects.toMatchObject({ code: 'invalid-name' });
    await expect(service.addShop(HID, 'a'.repeat(40))).resolves.toEqual(expect.any(String));
  });

  it('lists shops in the order they were created', async () => {
    const { service } = setup();
    await service.addShop(HID, 'Conad');
    await service.addShop(HID, 'Casa del Detersivo');
    expect(shopsOf(service).map((s) => s.name)).toEqual(['Conad', 'Casa del Detersivo']);
  });

  it('renames a shop, with the same name rules', async () => {
    const { service } = setup();
    const id = await service.addShop(HID, 'Conad');
    await service.renameShop(HID, id, ' Conad City ');
    expect(shopsOf(service)[0].name).toBe('Conad City');
    await expect(service.renameShop(HID, id, '')).rejects.toMatchObject({ code: 'invalid-name' });
  });

  it('keeps each household’s shops separate', async () => {
    const { service } = setup();
    await service.addShop(HID, 'Conad');
    expect(shopsOf(service, 'hh-2')).toEqual([]);
  });
});

describe('shop assignments', () => {
  it('assigns a category to a shop, and moves it when assigned again', async () => {
    const { service } = setup();
    const conad = await service.addShop(HID, 'Conad');
    const casa = await service.addShop(HID, 'Casa');
    await service.assignCategory(HID, 'dairy', conad);
    expect(assignmentsOf(service)).toEqual({ dairy: conad });
    await service.assignCategory(HID, 'dairy', casa);
    expect(assignmentsOf(service)).toEqual({ dairy: casa });
  });

  it('moves a category back to Any shop', async () => {
    const { service } = setup();
    const conad = await service.addShop(HID, 'Conad');
    await service.assignCategory(HID, 'dairy', conad);
    await service.assignCategory(HID, 'dairy', null);
    expect(assignmentsOf(service)).toEqual({});
  });

  it('refuses an unknown category', async () => {
    const { service } = setup();
    const conad = await service.addShop(HID, 'Conad');
    await expect(service.assignCategory(HID, 'toys', conad)).rejects.toMatchObject({ code: 'invalid-category' });
  });

  it('deleting a shop moves its categories back to Any shop and keeps the others', async () => {
    const { service } = setup();
    const conad = await service.addShop(HID, 'Conad');
    const casa = await service.addShop(HID, 'Casa');
    await service.assignCategory(HID, 'dairy', conad);
    await service.assignCategory(HID, 'fruits', conad);
    await service.assignCategory(HID, 'household', casa);

    await service.deleteShop(HID, conad);

    expect(shopsOf(service).map((s) => s.id)).toEqual([casa]);
    expect(assignmentsOf(service)).toEqual({ household: casa });
  });
});

describe('list view preference', () => {
  const viewOf = (preferences: ReturnType<typeof setup>['preferences'], uid: string) =>
    current<ListView>((l) => preferences.subscribeToListView(uid, l));

  it('defaults to By category and is saved per person', async () => {
    const { preferences } = setup();
    expect(viewOf(preferences, 'alice')).toBe('category');
    await preferences.saveListView('alice', 'shop');
    expect(viewOf(preferences, 'alice')).toBe('shop');
    expect(viewOf(preferences, 'bob')).toBe('category');
  });
});
