// File: src/product-service.mjs
const TTL_MS = 60_000;

const keyOf = (sku) => `product:${sku}`;

export class ProductService {
  #repository;
  #cache;

  constructor(repository, cache) {
    this.#repository = repository;
    this.#cache = cache;
  }

  // Cache-aside: cek cache, kalau miss baca database lalu isi cache.
  async getBySku(sku) {
    const key = keyOf(sku);

    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;

    const product = await this.#repository.findBySku(sku);
    if (product !== null) {
      this.#cache.set(key, product, TTL_MS);
    }
    return product;
  }

  // Invalidasi: tulis database dulu, baru hapus entri cache.
  async changePrice(sku, priceIdr) {
    const updated = await this.#repository.updatePrice(sku, priceIdr);
    this.#cache.delete(keyOf(sku));
    return updated;
  }

  // Write-through: tulis database, lalu langsung isi cache dengan nilai baru.
  async changePriceWriteThrough(sku, priceIdr) {
    const updated = await this.#repository.updatePrice(sku, priceIdr);
    this.#cache.set(keyOf(sku), updated, TTL_MS);
    return updated;
  }
}
