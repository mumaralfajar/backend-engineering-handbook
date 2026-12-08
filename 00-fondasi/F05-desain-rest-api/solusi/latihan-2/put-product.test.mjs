// File: solusi/latihan-2/put-product.test.mjs
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createApp } from '../../kode/src/app.mjs';
import { putRoute } from './put-product.mjs';

const full = { name: 'Kopi Gayo 250 g', category: 'minuman', priceIdr: 68000, stock: 40 };

async function start(t) {
  const server = createApp({ extraRoutes: [putRoute] });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/v1/products/prd-001`;
  const get = () => fetch(url);
  const put = (body, ifMatch) => fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(ifMatch && { 'If-Match': ifMatch }) },
    body: JSON.stringify(body),
  });
  return { get, put };
}

it('mengganti produk, dan mengulang PUT yang sama tidak mengubah state', async (t) => {
  const { get, put } = await start(t);
  const first = await put(full, (await get()).headers.get('etag'));
  assert.equal(first.status, 200);
  const second = await put(full, first.headers.get('etag'));
  assert.equal(second.status, 200);
  assert.equal(second.headers.get('etag'), first.headers.get('etag'));
  assert.deepEqual(await second.json(), { id: 'prd-001', ...full });
});

it('428 tanpa If-Match, 412 dengan ETag basi', async (t) => {
  const { put } = await start(t);
  assert.equal((await put(full)).status, 428);
  assert.equal((await put(full, '"basi"')).status, 412);
});

it('422 bila representasi tidak lengkap', async (t) => {
  const { get, put } = await start(t);
  const res = await put({ priceIdr: 1000 }, (await get()).headers.get('etag'));
  assert.equal(res.status, 422);
  const body = await res.json();
  assert.deepEqual(body.errors.map((e) => e.field), ['name', 'category', 'stock']);
});
