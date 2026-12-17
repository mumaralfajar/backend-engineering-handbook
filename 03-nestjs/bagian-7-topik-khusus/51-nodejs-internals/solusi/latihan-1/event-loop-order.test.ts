import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

describe('Latihan 1 — Event Loop Order', () => {
  it('menjalankan nextTick dan Promise microtask sebelum fase check/timer berikutnya', async () => {
    const order: string[] = [];
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        setImmediate(() => {
          order.push('immediate');
          resolve();
        });
        Promise.resolve().then(() => order.push('promise'));
        process.nextTick(() => order.push('nextTick'));
        order.push('sync');
      }, 0);
    });

    assert.deepEqual(order, ['sync', 'nextTick', 'promise', 'immediate']);
  });
});
