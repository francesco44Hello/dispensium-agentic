import { describe, it, expect } from 'vitest';
import { createPreferenceService } from '../services/preferenceService';
import { createMemoryDataBackend } from '../services/dataBackends/memoryDataBackend';

function setup() {
  const backend = createMemoryDataBackend().preferences;
  return { backend, service: createPreferenceService(backend) };
}

function current(service: ReturnType<typeof setup>['service'], uid: string): string[] {
  let value: string[] = ['unset'];
  const off = service.subscribeToCategoryOrder(uid, (next) => {
    value = next;
  });
  off();
  return value;
}

describe('category order preference', () => {
  it('is empty for someone who never saved one', () => {
    const { service } = setup();
    expect(current(service, 'alice')).toEqual([]);
  });

  it('saves an order per user, so one person never changes another', async () => {
    const { service } = setup();
    await service.saveCategoryOrder('alice', ['household', 'dairy']);
    expect(current(service, 'alice')).toEqual(['household', 'dairy']);
    expect(current(service, 'bob')).toEqual([]);
  });

  it('stores only known category keys, each once', async () => {
    const { service, backend } = setup();
    await service.saveCategoryOrder('alice', ['dairy', '<b>', 'dairy', 'fish']);
    let stored: string[] = [];
    backend.subscribeToCategoryOrder('alice', (order) => {
      stored = order;
    })();
    expect(stored).toEqual(['dairy', 'fish']);
  });

  it('cleans an order read back from the backend', async () => {
    const { service, backend } = setup();
    await backend.saveCategoryOrder('alice', ['dairy', 'not-a-category']);
    expect(current(service, 'alice')).toEqual(['dairy']);
  });

  it('resets to the default order by clearing the saved one', async () => {
    const { service } = setup();
    await service.saveCategoryOrder('alice', ['household']);
    await service.resetCategoryOrder('alice');
    expect(current(service, 'alice')).toEqual([]);
  });
});
