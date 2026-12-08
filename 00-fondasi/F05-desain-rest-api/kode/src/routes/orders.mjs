// File: src/routes/orders.mjs
import { setTimeout as sleep } from 'node:timers/promises';
import { readJson, sendJson } from '../http-utils.mjs';
import { fingerprintOf, readIdempotencyKey } from '../idempotency.mjs';
import { paginateByCursor, readInteger } from '../pagination.mjs';
import { notFound, ProblemError, validationFailed } from '../problem.mjs';

function listOrders({ res, url, store }) {
  const limit = readInteger(url.searchParams, 'limit', { fallback: 20, min: 1, max: 100 });
  const after = url.searchParams.get('after');
  const result = paginateByCursor(store.orders, { limit, after });

  const headers = {};
  if (result.page.nextCursor) {
    headers.Link = `</v1/orders?limit=${limit}&after=${result.page.nextCursor}>; rel="next"`;
  }
  sendJson(res, 200, result, headers);
}

function getOrder({ res, store, params }) {
  const order = store.orders.find((o) => o.id === params.id);
  if (!order) throw notFound(`Pesanan ${params.id}`);
  sendJson(res, 200, order);
}

function validateOrder(input, products) {
  const errors = [];
  if (typeof input.customerName !== 'string' || input.customerName.trim() === '') {
    errors.push({ field: 'customerName', message: 'wajib diisi' });
  }
  if (!Array.isArray(input.items) || input.items.length === 0) {
    errors.push({ field: 'items', message: 'minimal satu item' });
  } else {
    input.items.forEach((item, i) => {
      if (!products.some((p) => p.id === item?.productId)) {
        errors.push({ field: `items[${i}].productId`, message: 'produk tidak dikenal' });
      }
      if (!Number.isSafeInteger(item?.quantity) || item.quantity < 1 || item.quantity > 1000) {
        errors.push({ field: `items[${i}].quantity`, message: 'harus bilangan bulat 1 sampai 1000' });
      }
    });
  }
  if (errors.length > 0) throw validationFailed(errors);
}

// Harga dan total dihitung server. Angka kiriman client tidak dipercaya.
function buildOrder(input, store, clock) {
  const items = input.items.map(({ productId, quantity }) => ({ productId, quantity }));
  const priceOf = (id) => store.products.find((p) => p.id === id).priceIdr;
  const totalIdr = items.reduce((sum, item) => sum + priceOf(item.productId) * item.quantity, 0);
  const id = `ord-${String(store.orders.length + 1).padStart(4, '0')}`;
  return { id, customerName: input.customerName, items, totalIdr, createdAt: clock().toISOString() };
}

async function createOrder({ req, res, store, options }) {
  const { idempotency, idempotencyScope, clock, processingDelayMs } = options;
  // JSON.stringify menjaga batas antara scope dan key, sehingga dua pasangan berbeda tidak bisa menyatu.
  const key = JSON.stringify([idempotencyScope(req), readIdempotencyKey(req)]);
  const { raw, value } = await readJson(req);

  const attempt = idempotency.begin(key, fingerprintOf(raw));
  if (attempt.state === 'mismatch') {
    throw new ProblemError(422, 'idempotency-key-reused', 'Idempotency-Key sudah dipakai',
      'Key ini sudah dipakai untuk body yang berbeda. Buat key baru untuk operasi baru.');
  }
  if (attempt.state === 'in-progress') {
    throw new ProblemError(409, 'request-in-progress', 'Request yang sama masih diproses',
      'Tunggu sebentar, lalu ulangi dengan key yang sama.', { headers: { 'Retry-After': '1' } });
  }
  if (attempt.state === 'replay') {
    const { status, body, headers } = attempt.response;
    return sendJson(res, status, body, { ...headers, 'Idempotency-Replayed': 'true' });
  }

  try {
    validateOrder(value, store.products);
    await sleep(processingDelayMs); // meniru pekerjaan lambat (payment gateway, database)
    const order = buildOrder(value, store, clock);
    store.orders.push(order);
    const headers = { Location: `/v1/orders/${order.id}` };
    idempotency.complete(key, { status: 201, body: order, headers });
    sendJson(res, 201, order, headers);
  } catch (error) {
    idempotency.release(key); // gagal: client boleh mencoba lagi dengan key yang sama
    throw error;
  }
}

export const orderRoutes = [
  { method: 'GET', path: '/v1/orders', handler: listOrders },
  { method: 'POST', path: '/v1/orders', handler: createOrder },
  { method: 'GET', path: '/v1/orders/{id}', handler: getOrder },
];
