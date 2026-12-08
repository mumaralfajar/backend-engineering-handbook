// File: src/routes/products.mjs
import { etagOf, matchesIfMatch, matchesIfNoneMatch } from '../etag.mjs';
import { readJson, sendEmpty, sendJson } from '../http-utils.mjs';
import { paginateByOffset, readInteger } from '../pagination.mjs';
import { badQuery, notFound, ProblemError, validationFailed } from '../problem.mjs';

// Allowlist: hanya parameter dan field yang disebut di sini yang diterima.
const QUERY_PARAMS = ['category', 'maxPrice', 'sort', 'limit', 'offset'];
const SORT_FIELDS = ['name', 'priceIdr', 'stock'];

function parseSort(value) {
  return value.split(',').map((term) => {
    const direction = term.startsWith('-') ? -1 : 1;
    const field = term.replace(/^-/, '');
    if (!SORT_FIELDS.includes(field)) {
      throw badQuery(`Tidak bisa sort berdasarkan "${field}". Pilihan: ${SORT_FIELDS.join(', ')}.`);
    }
    return { field, direction };
  });
}

const compareBy = (terms) => (a, b) => {
  for (const { field, direction } of terms) {
    const result = typeof a[field] === 'string'
      ? a[field].localeCompare(b[field])
      : a[field] - b[field];
    if (result !== 0) return result * direction;
  }
  return a.id.localeCompare(b.id); // tie-breaker agar urutan antar-halaman stabil
};

function listProducts({ res, url, store }) {
  const params = url.searchParams;
  for (const name of params.keys()) {
    if (!QUERY_PARAMS.includes(name)) throw badQuery(`Parameter "${name}" tidak dikenal.`);
  }

  const category = params.get('category');
  const maxPrice = readInteger(params, 'maxPrice', { fallback: Infinity, min: 0, max: 1e12 });
  const limit = readInteger(params, 'limit', { fallback: 20, min: 1, max: 100 });
  const offset = readInteger(params, 'offset', { fallback: 0, min: 0, max: 1e6 });

  const matched = store.products
    .filter((p) => (category === null || p.category === category) && p.priceIdr <= maxPrice)
    .sort(compareBy(parseSort(params.get('sort') ?? 'name')));

  sendJson(res, 200, paginateByOffset(matched, { limit, offset }));
}

export function findProduct(store, id) {
  const product = store.products.find((p) => p.id === id);
  if (!product) throw notFound(`Produk ${id}`);
  return product;
}

function getProduct({ req, res, store, params }) {
  const product = findProduct(store, params.id);
  const etag = etagOf(product);
  // 304 harus membawa header validasi dan cache yang sama dengan 200 (RFC 9110).
  const headers = { ETag: etag, 'Cache-Control': 'no-cache' };
  if (matchesIfNoneMatch(req.headers['if-none-match'], etag)) {
    return sendEmpty(res, 304, headers);
  }
  sendJson(res, 200, product, headers);
}

// Dipakai sebelum mengubah data: tolak bila client mengubah versi yang sudah basi.
export function requireCurrentVersion(req, current) {
  const ifMatch = req.headers['if-match'];
  if (ifMatch === undefined) {
    throw new ProblemError(428, 'precondition-required', 'If-Match wajib',
      'Ambil resource dengan GET, lalu kirim nilai ETag-nya di header If-Match.');
  }
  if (!matchesIfMatch(ifMatch, etagOf(current))) {
    throw new ProblemError(412, 'precondition-failed', 'Resource sudah berubah',
      'ETag tidak cocok. Ambil versi terbaru, gabungkan perubahan Anda, lalu kirim ulang.');
  }
}

const isText = (v) => (typeof v === 'string' && v.trim() !== '') || 'harus teks yang tidak kosong';

export const PRODUCT_RULES = {
  name: isText,
  category: isText,
  // Batas atas menjaga total pesanan tetap di rentang integer yang akurat.
  priceIdr: (v) => (Number.isSafeInteger(v) && v > 0 && v <= 1_000_000_000)
    || 'harus bilangan bulat 1 sampai 1000000000',
  stock: (v) => (Number.isSafeInteger(v) && v >= 0) || 'harus bilangan bulat 0 atau lebih',
};

export function validateProductFields(input) {
  const errors = [];
  for (const [field, value] of Object.entries(input)) {
    const result = Object.hasOwn(PRODUCT_RULES, field)
      ? PRODUCT_RULES[field](value)
      : 'field tidak bisa diubah';
    if (result !== true) errors.push({ field, message: result });
  }
  if (errors.length > 0) throw validationFailed(errors);
}

async function patchProduct({ req, res, store, params }) {
  const { value } = await readJson(req, ['application/merge-patch+json']);
  // Mulai dari sini tidak ada await: cek ETag dan perubahan tidak bisa diselingi request lain.
  const product = findProduct(store, params.id);
  requireCurrentVersion(req, product);
  validateProductFields(value);
  Object.assign(product, value);
  sendJson(res, 200, product, { ETag: etagOf(product) });
}

function deleteProduct({ res, store, params }) {
  const product = findProduct(store, params.id);
  store.products.splice(store.products.indexOf(product), 1);
  sendEmpty(res, 204);
}

export const productRoutes = [
  { method: 'GET', path: '/v1/products', handler: listProducts },
  { method: 'GET', path: '/v1/products/{id}', handler: getProduct },
  { method: 'PATCH', path: '/v1/products/{id}', handler: patchProduct },
  { method: 'DELETE', path: '/v1/products/{id}', handler: deleteProduct },
];
