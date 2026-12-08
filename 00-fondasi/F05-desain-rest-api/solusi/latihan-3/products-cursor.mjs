// File: solusi/latihan-3/products-cursor.mjs
import { sendJson } from '../../kode/src/http-utils.mjs';
import { readInteger } from '../../kode/src/pagination.mjs';
import { badQuery } from '../../kode/src/problem.mjs';

// Urutan (priceIdr, id): harga bisa kembar, id membuat posisi setiap baris unik.
const byPrice = (a, b) => a.priceIdr - b.priceIdr || a.id.localeCompare(b.id);

const encode = ({ priceIdr, id }) => Buffer.from(JSON.stringify([priceIdr, id])).toString('base64url');

function decode(cursor) {
  try {
    const [priceIdr, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (Number.isSafeInteger(priceIdr) && typeof id === 'string') return { priceIdr, id };
  } catch {
    // jatuh ke error di bawah
  }
  throw badQuery('Parameter after bukan cursor yang valid.');
}

function listByPrice({ res, url, store }) {
  const limit = readInteger(url.searchParams, 'limit', { fallback: 20, min: 1, max: 100 });
  const after = url.searchParams.get('after');
  const position = after === null ? null : decode(after);

  const rows = store.products
    .filter((product) => position === null || byPrice(product, position) > 0)
    .sort(byPrice);
  const data = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  sendJson(res, 200, {
    data,
    page: { limit, hasMore, nextCursor: hasMore ? encode(data.at(-1)) : null },
  });
}

// Mengganti GET /v1/products bawaan karena extraRoutes diperiksa lebih dulu.
export const cursorRoute = { method: 'GET', path: '/v1/products', handler: listByPrice };
