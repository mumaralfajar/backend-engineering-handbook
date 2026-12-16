import assert from 'node:assert/strict';
import { test } from 'node:test';

test('bounded LRU membuang entri tertua saat kapasitas penuh', () => {
  const max = 2;
  const cache = new Map<string, string>();
  const set = (k: string, v: string) => {
    if (cache.size >= max) cache.delete(cache.keys().next().value!);
    cache.set(k, v);
  };
  set('a', '1');
  set('b', '2');
  set('c', '3');
  assert.equal(cache.size, 2);
  assert.equal(cache.has('a'), false);
});
