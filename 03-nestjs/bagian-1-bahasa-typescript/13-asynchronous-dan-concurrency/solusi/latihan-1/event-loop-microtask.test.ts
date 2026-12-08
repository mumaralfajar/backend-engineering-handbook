import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rekamUrutanLoopAsync } from './event-loop-microtask.ts';

describe('latihan-1 event loop & microtask', () => {
  it('menjalankan SYNC -> MICRO -> MACRO secara berurutan', async () => {
    assert.deepEqual(await rekamUrutanLoopAsync(), ['SYNC', 'MICRO', 'MACRO']);
  });
});
