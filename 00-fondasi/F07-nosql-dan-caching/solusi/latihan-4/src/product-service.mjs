// File: src/product-service.mjs
const TTL_MS = 60_000;

const keyOf = (sku) => `product:${sku}`;

export class ProductService {
  #repository;
  #cache;
  #inFlight = new Map(); // key -> Promise pembacaan yang sedang berjalan

  constructor(repository, cache) {
    this.#repository = repository;
    this.#cache = cache;
  }

  async getBySku(sku) {
    const key = keyOf(sku);

    const cached = this.#cache.get(key);
    if (cached !== undefined) return cached;

    // Sudah ada yang sedang mengambil key ini: tunggu hasilnya saja.
    let pending = this.#inFlight.get(key);
    if (pending === undefined) {
      pending = this.#load(sku, key).finally(() => this.#inFlight.delete(key));
      this.#inFlight.set(key, pending);
    }
    return structuredClone(await pending);
  }

  async #load(sku, key) {
    const product = await this.#repository.findBySku(sku);
    if (product !== null) this.#cache.set(key, product, TTL_MS);
    return product;
  }
}
