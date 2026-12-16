import assert from 'node:assert/strict';
import { test } from 'node:test';

interface StorePort {
  save(id: string): void;
  has(id: string): boolean;
}

class CreateBookingUseCase {
  private readonly store: StorePort;
  constructor(store: StorePort) {
    this.store = store;
  }
  run(id: string): string {
    this.store.save(id);
    return `CREATED:${id}`;
  }
}

test('use case hexagonal berjalan memakai fake port tanpa database', () => {
  const saved = new Set<string>();
  const fakePort: StorePort = {
    save: (id) => saved.add(id),
    has: (id) => saved.has(id),
  };
  const uc = new CreateBookingUseCase(fakePort);
  assert.equal(uc.run('bk-1'), 'CREATED:bk-1');
  assert.equal(fakePort.has('bk-1'), true);
});
