// File: kode/test/proxy.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { buatBackend, buatProxy } from '../proxy.mjs';
import { jalankan } from './bantu.mjs';

test('proxy membagi request bergantian dan menimpa X-Forwarded-For', async (t) => {
  const a = await jalankan(t, buatBackend('A'));
  const b = await jalankan(t, buatBackend('B'));
  const proxy = await jalankan(t, buatProxy([a, b].map((url) => Number(new URL(url).port))));

  const hasil = [];
  for (let i = 0; i < 3; i++) {
    const res = await fetch(proxy, { headers: { 'X-Forwarded-For': '203.0.113.9' } });
    hasil.push(await res.json());
  }
  assert.deepEqual(hasil.map((h) => h.dilayaniOleh), ['A', 'B', 'A']);
  assert.equal(hasil[0].xForwardedFor, '127.0.0.1');
});

test('backend mati menghasilkan 502', async (t) => {
  const proxy = await jalankan(t, buatProxy([1])); // port 1 tidak ada pendengarnya
  assert.equal((await fetch(proxy)).status, 502);
});
