// File: solusi/latihan-4/expiring-store.test.mjs
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createApp } from '../../kode/src/app.mjs';
import { createExpiringStore, scopeByClient } from './expiring-store.mjs';

const DAY = 24 * 60 * 60 * 1000;

async function start(t) {
  let now = 0;
  const server = createApp({
    idempotency: createExpiringStore({ ttlMs: DAY, clock: () => now }),
    idempotencyScope: scopeByClient,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/v1/orders`;
  const post = async (client, quantity = 1) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': 'key-1',
        'X-Client-Id': client,
      },
      body: JSON.stringify({ customerName: 'Dewi', items: [{ productId: 'prd-001', quantity }] }),
    });
    return { status: res.status, replayed: res.headers.get('idempotency-replayed') === 'true' };
  };
  return { post, advance: (ms) => { now += ms; } };
}

it('diputar ulang sebelum TTL habis, diproses baru sesudahnya', async (t) => {
  const { post, advance } = await start(t);
  assert.deepEqual(await post('toko-a'), { status: 201, replayed: false });
  advance(DAY - 1);
  assert.deepEqual(await post('toko-a'), { status: 201, replayed: true });
  advance(1);
  assert.deepEqual(await post('toko-a'), { status: 201, replayed: false });
});

it('key yang sama dari client berbeda tidak saling bertabrakan', async (t) => {
  const { post } = await start(t);
  assert.deepEqual(await post('toko-a', 1), { status: 201, replayed: false });
  assert.deepEqual(await post('toko-b', 2), { status: 201, replayed: false });
  assert.equal((await post('toko-a', 2)).status, 422);
});
