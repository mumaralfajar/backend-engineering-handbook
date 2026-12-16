import assert from 'node:assert/strict';
import { test } from 'node:test';

test('backpressure queue menolak tugas baru saat kapasitas penuh', () => {
  const maxQueue = 2;
  const q: string[] = [];
  const enqueue = (item: string) => {
    if (q.length >= maxQueue) return false;
    q.push(item);
    return true;
  };
  assert.equal(enqueue('j1'), true);
  assert.equal(enqueue('j2'), true);
  assert.equal(enqueue('j3'), false);
});
