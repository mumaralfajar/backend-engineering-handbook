// File: test/api.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { createApp } from '../src/app.mjs';

// Setiap test mendapat server dan data baru di port acak.
async function startApi(t, options) {
  const server = createApp(options);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;
  return (path, init) => fetch(base + path, init);
}

const order = { customerName: 'Budi Santoso', items: [{ productId: 'prd-001', quantity: 2 }] };

const postOrder = (api, key, body = order) =>
  api('/v1/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(key && { 'Idempotency-Key': key }) },
    body: JSON.stringify(body),
  });

const patch = (api, id, body, ifMatch) =>
  api(`/v1/products/${id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/merge-patch+json',
      ...(ifMatch && { 'If-Match': ifMatch }),
    },
    body: JSON.stringify(body),
  });

async function assertProblem(response, status, slug) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get('content-type'), 'application/problem+json');
  const body = await response.json();
  assert.equal(body.status, status);
  assert.equal(body.type, `https://api.example.com/problems/${slug}`);
  return body;
}

describe('daftar produk', () => {
  it('filter, sort, dan offset pagination', async (t) => {
    const api = await startApi(t);
    const res = await api('/v1/products?maxPrice=30000&sort=priceIdr,-name&limit=2');
    const body = await res.json();
    assert.deepEqual(body.data.map((p) => p.id), ['prd-002', 'prd-005']);
    assert.deepEqual(body.page, { limit: 2, offset: 0, total: 3 });
  });

  it('menolak sort, parameter, dan limit yang tidak dikenal', async (t) => {
    const api = await startApi(t);
    await assertProblem(await api('/v1/products?sort=secret'), 400, 'invalid-query');
    await assertProblem(await api('/v1/products?warna=merah'), 400, 'invalid-query');
    await assertProblem(await api('/v1/products?limit=1000'), 400, 'invalid-query');
  });
});

describe('routing dan error', () => {
  it('404 untuk resource yang tidak ada', async (t) => {
    const api = await startApi(t);
    await assertProblem(await api('/v1/products/prd-999'), 404, 'not-found');
    await assertProblem(await api('//'), 404, 'not-found');
  });

  it('405 disertai header Allow', async (t) => {
    const api = await startApi(t);
    const res = await api('/v1/orders/ord-0001', { method: 'DELETE' });
    assert.equal(res.headers.get('allow'), 'GET, HEAD');
    await assertProblem(res, 405, 'method-not-allowed');
  });

  it('415 dan 400 untuk body yang salah', async (t) => {
    const api = await startApi(t);
    const send = (type, body) => api('/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': type, 'Idempotency-Key': 'k-1' },
      body,
    });
    await assertProblem(await send('text/plain', 'halo'), 415, 'unsupported-media-type');
    await assertProblem(await send('application/json', '{rusak'), 400, 'invalid-json');
  });

  it('413 untuk body terlalu besar, server tetap melayani', async (t) => {
    const api = await startApi(t);
    for (const size of [17 * 1024, 5 * 1024 * 1024]) {
      const res = await postOrder(api, 'k-1', { customerName: 'x'.repeat(size) });
      await assertProblem(res, 413, 'content-too-large');
    }
    assert.equal((await api('/v1/products/prd-001')).status, 200);
  });

  it('DELETE berulang: 204 lalu 404, state server tetap sama', async (t) => {
    const api = await startApi(t);
    assert.equal((await api('/v1/products/prd-006', { method: 'DELETE' })).status, 204);
    assert.equal((await api('/v1/products/prd-006', { method: 'DELETE' })).status, 404);
  });
});

describe('ETag', () => {
  it('304 bila client sudah punya versi terbaru', async (t) => {
    const api = await startApi(t);
    const etag = (await api('/v1/products/prd-001')).headers.get('etag');
    const res = await api('/v1/products/prd-001', { headers: { 'If-None-Match': etag } });
    assert.equal(res.status, 304);
    assert.equal(res.headers.get('cache-control'), 'no-cache');
    assert.equal(await res.text(), '');
  });

  it('mencegah lost update', async (t) => {
    const api = await startApi(t);
    const etag = (await api('/v1/products/prd-001')).headers.get('etag');

    await assertProblem(await patch(api, 'prd-001', { stock: 39 }), 428, 'precondition-required');
    const first = await patch(api, 'prd-001', { priceIdr: 70000 }, etag);
    assert.equal(first.status, 200);
    assert.notEqual(first.headers.get('etag'), etag);
    // Client kedua masih memegang ETag lama.
    const stale = await patch(api, 'prd-001', { stock: 39 }, etag);
    await assertProblem(stale, 412, 'precondition-failed');
    // Weak ETag tidak sah untuk If-Match.
    const weak = await patch(api, 'prd-001', { stock: 39 }, `W/${first.headers.get('etag')}`);
    await assertProblem(weak, 412, 'precondition-failed');
  });

  it('422 menyebut field yang salah', async (t) => {
    const api = await startApi(t);
    const res = await patch(api, 'prd-001', { priceIdr: -5, id: 'prd-x' }, '*');
    const body = await assertProblem(res, 422, 'validation-failed');
    assert.deepEqual(body.errors.map((e) => e.field), ['priceIdr', 'id']);
    const huge = { customerName: 'Budi', items: [{ productId: 'prd-001', quantity: 1001 }] };
    await assertProblem(await postOrder(api, 'key-besar', huge), 422, 'validation-failed');
    await assertProblem(await patch(api, 'prd-001', { priceIdr: 2e9 }, '*'), 422, 'validation-failed');
  });
});

describe('Idempotency-Key', () => {
  it('request ulang mengembalikan hasil pertama tanpa pesanan kedua', async (t) => {
    const api = await startApi(t);
    const first = await postOrder(api, 'key-1');
    const second = await postOrder(api, 'key-1');
    assert.equal(first.status, 201);
    assert.equal(second.status, 201);
    assert.equal(second.headers.get('idempotency-replayed'), 'true');
    assert.equal(second.headers.get('location'), first.headers.get('location'));
    assert.deepEqual(await second.json(), await first.json());
    const list = await (await api('/v1/orders?limit=100')).json();
    assert.equal(list.data.length, 6);
  });

  it('400 tanpa key, 422 bila key dipakai untuk body lain', async (t) => {
    const api = await startApi(t);
    await assertProblem(await postOrder(api), 400, 'idempotency-key-required');
    await postOrder(api, 'key-1');
    const other = { ...order, customerName: 'Siti' };
    await assertProblem(await postOrder(api, 'key-1', other), 422, 'idempotency-key-reused');
  });

  it('409 bila request pertama masih diproses', async (t) => {
    const api = await startApi(t, { processingDelayMs: 100 });
    const responses = await Promise.all([postOrder(api, 'key-1'), postOrder(api, 'key-1')]);
    assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
  });

  it('key dilepas bila validasi gagal', async (t) => {
    const api = await startApi(t);
    await assertProblem(await postOrder(api, 'key-1', { items: [] }), 422, 'validation-failed');
    assert.equal((await postOrder(api, 'key-1')).status, 201);
  });
});

describe('cursor pagination', () => {
  it('tidak menduplikasi data walau ada pesanan baru', async (t) => {
    const api = await startApi(t, { clock: () => new Date('2026-02-01T00:00:00.000Z') });
    const seen = [];
    let path = '/v1/orders?limit=2';
    while (path) {
      const res = await api(path);
      seen.push(...(await res.json()).data.map((o) => o.id));
      path = res.headers.get('link')?.match(/<([^>]+)>/)[1];
      if (seen.length === 2) await postOrder(api, 'key-baru');
    }
    assert.deepEqual(seen, ['ord-0005', 'ord-0004', 'ord-0003', 'ord-0002', 'ord-0001']);
  });

  it('400 untuk cursor yang rusak', async (t) => {
    const api = await startApi(t);
    await assertProblem(await api('/v1/orders?after=ngawur'), 400, 'invalid-query');
  });
});

// Contract test sederhana: setiap operasi di openapi.yaml harus benar-benar ada di server.
describe('openapi.yaml', () => {
  it('semua operasi yang didokumentasikan tersedia', async (t) => {
    const api = await startApi(t);
    const yaml = readFileSync(new URL('../openapi.yaml', import.meta.url), 'utf8');
    const operations = [];
    let path;
    for (const line of yaml.split(/\r?\n/)) {
      path = line.match(/^  (\/\S+):$/)?.[1] ?? path;
      const method = line.match(/^    (get|put|post|patch|delete):$/)?.[1];
      if (method) operations.push([method.toUpperCase(), path]);
    }
    assert.equal(operations.length, 7);
    for (const [method, template] of operations) {
      const id = template.startsWith('/products') ? 'prd-001' : 'ord-0001';
      const res = await api(`/v1${template.replace('{id}', id)}`, { method });
      assert.ok(![404, 405].includes(res.status), `${method} ${template} -> ${res.status}`);
    }
  });
});
