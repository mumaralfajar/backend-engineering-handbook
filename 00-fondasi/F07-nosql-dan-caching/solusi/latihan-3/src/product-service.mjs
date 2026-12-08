// File: src/product-service.mjs
const TTL_MS = 60_000;
const MISSING_TTL_MS = 5_000; // pendek: produk bisa saja segera dibuat

const keyOf = (sku) => `product:${sku}`;

export class ProductService {
  #repository;
  #cache;

  constructor(repository, cache) {
    this.#repository = repository;
    this.#cache = cache;
  }

  async getBySku(sku) {
    const key = keyOf(sku);

    // undefined = belum ada di cache; null = sudah diketahui tidak ada.
    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;

    const product = await this.#repository.findBySku(sku);
    this.#cache.set(key, product, product === null ? MISSING_TTL_MS : TTL_MS);
    return product;
  }
}
