// File: src/product-service.mjs
const TTL_MS = 60_000;

const keyOf = (sku) => `product:${sku}`;

export class ProductService {
  #repository;
  #cache;
  #generations = new Map(); // key -> berapa kali key ini diinvalidasi

  constructor(repository, cache) {
    this.#repository = repository;
    this.#cache = cache;
  }

  async getBySku(sku) {
    const key = keyOf(sku);

    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;

    const generationBefore = this.#generations.get(key) ?? 0;
    const product = await this.#repository.findBySku(sku);
    const unchanged = (this.#generations.get(key) ?? 0) === generationBefore;

    // Kalau ada invalidasi selagi kita membaca, hasil ini mungkin basi: jangan simpan.
    if (product !== null && unchanged) {
      this.#cache.set(key, product, TTL_MS);
    }
    return product;
  }

  async changePrice(sku, priceIdr) {
    const key = keyOf(sku);
    const updated = await this.#repository.updatePrice(sku, priceIdr);
    this.#generations.set(key, (this.#generations.get(key) ?? 0) + 1);
    this.#cache.delete(key);
    return updated;
  }
}
