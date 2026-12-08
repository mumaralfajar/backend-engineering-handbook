// File: solusi/latihan-2/put-product.mjs
import { etagOf } from '../../kode/src/etag.mjs';
import { readJson, sendJson } from '../../kode/src/http-utils.mjs';
import { validationFailed } from '../../kode/src/problem.mjs';
import {
  findProduct, PRODUCT_RULES, requireCurrentVersion, validateProductFields,
} from '../../kode/src/routes/products.mjs';

async function putProduct({ req, res, store, params }) {
  const { value } = await readJson(req);
  const product = findProduct(store, params.id);
  requireCurrentVersion(req, product);

  // PUT mengganti seluruh representasi, jadi semua field yang bisa ditulis wajib ada.
  const missing = Object.keys(PRODUCT_RULES).filter((field) => !Object.hasOwn(value, field));
  if (missing.length > 0) {
    throw validationFailed(missing.map((field) => ({ field, message: 'wajib ada pada PUT' })));
  }
  validateProductFields(value);

  Object.assign(product, value); // id tetap berasal dari URI
  sendJson(res, 200, product, { ETag: etagOf(product) });
}

export const putRoute = { method: 'PUT', path: '/v1/products/{id}', handler: putProduct };
