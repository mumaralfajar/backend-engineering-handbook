// File: solusi/latihan-3/products-cursor.test.mjs
import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createApp } from '../../kode/src/app.mjs';
import { createStore } from '../../kode/src/store.mjs';
import { cursorRoute } from './products-cursor.mjs';

async function start(t, store) {
  const server = createApp({ store, extraRoutes: [cursorRoute] });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/v1/products`;
  return (query) => fetch(base + query);
}

it('tidak ada duplikat atau yang terlewat walau data berubah', async (t) => {
  const store = createStore();
  const list = await start(t, store);
  const seen = [];
  let cursor = null;
  do {
    const query = cursor ? `?limit=2&after=${cursor}` : '?limit=2';
    const body = await (await list(query)).json();
    seen.push(...body.data.map((p) => p.id));
    cursor = body.page.nextCursor;
    if (seen.length === 2) {
      // Satu produk murah baru masuk, dan baris yang ditunjuk cursor (sudah dibaca) dihapus.
      store.products.push({ id: 'prd-007', name: 'Garam', category: 'bumbu', priceIdr: 5000, stock: 1 });
      store.products.splice(store.products.findIndex((p) => p.id === 'prd-005'), 1);
    }
  } while (cursor);
  // prd-002 dan prd-005 harganya sama (18000): tie-breaker id menentukan urutan.
  assert.deepEqual(seen, ['prd-002', 'prd-005', 'prd-003', 'prd-004', 'prd-001', 'prd-006']);
});

it('batas halaman di antara dua harga yang sama', async (t) => {
  const list = await start(t, createStore());
  const first = await (await list('?limit=1')).json();
  const second = await (await list(`?limit=1&after=${first.page.nextCursor}`)).json();
  assert.deepEqual([first.data[0].id, second.data[0].id], ['prd-002', 'prd-005']);
});

it('400 untuk cursor rusak', async (t) => {
  const list = await start(t, createStore());
  assert.equal((await list('?after=ngawur')).status, 400);
});
