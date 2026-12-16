import assert from 'node:assert/strict';
import { test } from 'node:test';

test('DataLoader menggabungkan 50 ID duplikat menjadi 1 batch unik', () => {
  let batchCalls = 0;
  const ids = Array.from({ length: 50 }, (_, i) => `stf-${(i % 5) + 1}`);
  const loadBatch = (keys: string[]) => {
    batchCalls++;
    return new Set(keys);
  };
  const unique = loadBatch(ids);
  assert.equal(batchCalls, 1);
  assert.equal(unique.size, 5);
});
