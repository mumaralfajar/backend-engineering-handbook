// File: test/ttl-cache.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TtlCache } from '../src/ttl-cache.mjs';

function setup() {
  const time = { now: 0 };
  return { time, cache: new TtlCache({ clock: () => time.now }) };
}

test('nilai tersedia sebelum TTL habis, hilang tepat saat habis', () => {
  const { time, cache } = setup();
  cache.set('a', 1, 1000);

  time.now = 999;
  assert.equal(cache.get('a'), 1);
  time.now = 1000;
  assert.equal(cache.get('a'), undefined);
});

test('mengubah object hasil get tidak mengubah isi cache', () => {
  const { cache } = setup();
  cache.set('p', { priceIdr: 100 }, 1000);

  cache.get('p').priceIdr = 0;

  assert.deepEqual(cache.get('p'), { priceIdr: 100 });
});

test('TTL wajib bilangan bulat positif', () => {
  const { cache } = setup();
  assert.throws(() => cache.set('a', 1), RangeError);
  assert.throws(() => cache.set('a', 1, 0), RangeError);
});
