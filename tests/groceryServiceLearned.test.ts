import { describe, it, expect } from 'vitest';
import { createGroceryService, type GroceryBackend } from '../services/groceryService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';
import type { LearnedCategories } from '../types/category';
import type { GroceryItem } from '../types/grocery';

const HID = 'hh-1';

// An optional replacement for setLearnedCategory, to simulate a failing write.
function setup(writeLearned?: GroceryBackend['setLearnedCategory']) {
  const memory = createMemoryDataBackend().groceries;
  const backend: GroceryBackend = writeLearned ? { ...memory, setLearnedCategory: writeLearned } : memory;
  return { backend, service: createGroceryService(backend) };
}

function current<T>(subscribe: (listener: (value: T) => void) => () => void): T {
  let value!: T;
  const off = subscribe((next) => {
    value = next;
  });
  off();
  return value;
}

type Setup = ReturnType<typeof setup>;
const itemsOf = ({ backend }: Setup) => current<GroceryItem[]>((l) => backend.subscribeToGroceries(HID, l));
const learnedOf = ({ service }: Setup) => current<LearnedCategories>((l) => service.subscribeToLearnedCategories(HID, l));

function itemAt(items: GroceryItem[], index: number): GroceryItem {
  const item = items[index];
  if (!item) throw new Error(`no item at position ${index}`);
  return item;
}

function byName(s: Setup, name: string): GroceryItem {
  const item = itemsOf(s).find((candidate) => candidate.name === name);
  if (!item) throw new Error(`no item named ${name}`);
  return item;
}

describe('moveItem', () => {
  it('moves the item and remembers its name for the household', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await s.service.moveItem(HID, byName(s, 'Fairy'), 'household', true, itemsOf(s), {});
    expect(byName(s, 'Fairy').category).toBe('household');
    expect(learnedOf(s)).toEqual({ fairy: 'household' });
  });

  it('files the next item with that name in the remembered category', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await s.service.moveItem(HID, byName(s, 'Fairy'), 'household', true, itemsOf(s), {});
    await s.service.addItem(HID, 'carol', 'fairy limone');
    expect(byName(s, 'fairy limone').category).toBe('household');
  });

  it('moves only this item when remember is off', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Candele');
    await s.service.moveItem(HID, byName(s, 'Candele'), 'household', false, itemsOf(s), {});
    expect(byName(s, 'Candele').category).toBe('household');
    expect(learnedOf(s)).toEqual({});
  });

  it('also moves unticked items with the same name when it remembers, but not ticked ones', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await s.service.addItem(HID, 'alice', 'FAIRY ');
    await s.service.addItem(HID, 'alice', 'fairy');
    const ticked = itemAt(itemsOf(s), 2);
    await s.service.setCompleted(HID, ticked.id, true);
    await s.service.moveItem(HID, itemAt(itemsOf(s), 0), 'household', true, itemsOf(s), {});
    expect(itemsOf(s).map((item) => item.category)).toEqual(['household', 'household', 'other']);
  });

  it('rejects an unknown category and writes nothing', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await expect(s.service.moveItem(HID, byName(s, 'Fairy'), 'gadgets', true, itemsOf(s), {})).rejects.toMatchObject({
      code: 'invalid-category',
    });
    expect(byName(s, 'Fairy').category).toBe('other');
    expect(learnedOf(s)).toEqual({});
  });

  it('moves but does not remember a name longer than 60 characters', async () => {
    const s = setup();
    const long = `Detersivo ${'x'.repeat(60)}`;
    await s.service.addItem(HID, 'alice', long);
    await s.service.moveItem(HID, byName(s, long), 'household', true, itemsOf(s), {});
    expect(byName(s, long).category).toBe('household');
    expect(learnedOf(s)).toEqual({});
  });

  it('moves but does not remember a new name once 600 names are remembered', async () => {
    const s = setup();
    const full: LearnedCategories = Object.fromEntries(Array.from({ length: 600 }, (_, i) => [`n${i}`, 'pantry']));
    await s.service.addItem(HID, 'alice', 'Fairy');
    const undo = await s.service.moveItem(HID, byName(s, 'Fairy'), 'household', true, itemsOf(s), full);
    expect(byName(s, 'Fairy').category).toBe('household');
    expect(undo.key).toBeNull();
    expect(learnedOf(s)).toEqual({});
  });

  it.each(['constructor', 'toString'])('moves "%s" and undoes it without leaving a remembered name behind', async (name) => {
    const s = setup();
    await s.service.addItem(HID, 'alice', name);
    const before = byName(s, name).category;
    const undo = await s.service.moveItem(HID, byName(s, name), 'household', true, itemsOf(s), {});
    expect(byName(s, name).category).toBe('household');
    await s.service.undoMove(HID, undo);
    expect(byName(s, name).category).toBe(before);
    expect(learnedOf(s)).toEqual({});
    expect(await s.backend.getLearnedCategories(HID)).toEqual({});
  });

  it('moves nothing when the learned name cannot be saved', async () => {
    const s = setup(async () => {
      throw new Error('offline');
    });
    await s.service.addItem(HID, 'alice', 'Fairy');
    await expect(s.service.moveItem(HID, byName(s, 'Fairy'), 'household', true, itemsOf(s), {})).rejects.toThrow('offline');
    expect(byName(s, 'Fairy').category).toBe('other');
  });

  it('moves but never remembers a name Firestore reserves', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', '__name__');
    await s.service.moveItem(HID, byName(s, '__name__'), 'household', true, itemsOf(s), {});
    expect(byName(s, '__name__').category).toBe('household');
    expect(learnedOf(s)).toEqual({});
  });

  it('moves the tapped item even when it is missing from the items it was given', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await s.service.addItem(HID, 'alice', 'fairy');
    await s.service.moveItem(HID, itemAt(itemsOf(s), 0), 'household', true, [], {});
    expect(itemsOf(s).map((item) => item.category)).toEqual(['household', 'other']);
  });
});

describe('undoMove', () => {
  it('puts every moved item back and forgets a name that was new', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await s.service.addItem(HID, 'alice', 'fairy');
    const undo = await s.service.moveItem(HID, itemAt(itemsOf(s), 0), 'household', true, itemsOf(s), {});
    await s.service.undoMove(HID, undo);
    expect(itemsOf(s).map((item) => item.category)).toEqual(['other', 'other']);
    expect(learnedOf(s)).toEqual({});
  });

  it('restores the category a name had before', async () => {
    const s = setup();
    await s.service.addItem(HID, 'alice', 'Fairy');
    await s.service.moveItem(HID, byName(s, 'Fairy'), 'snacks', true, itemsOf(s), {});
    const undo = await s.service.moveItem(HID, byName(s, 'Fairy'), 'household', true, itemsOf(s), learnedOf(s));
    await s.service.undoMove(HID, undo);
    expect(byName(s, 'Fairy').category).toBe('snacks');
    expect(learnedOf(s)).toEqual({ fairy: 'snacks' });
  });
});

describe('subscribeToLearnedCategories', () => {
  it('passes on only valid entries', async () => {
    const s = setup();
    await s.backend.setLearnedCategory(HID, 'fairy', 'household');
    await s.backend.setLearnedCategory(HID, 'bad', 'gadgets');
    expect(learnedOf(s)).toEqual({ fairy: 'household' });
  });
});
