// File: src/product-repository.mjs
// Pengganti database untuk belajar. readCount menunjukkan berapa kali "database" dibaca.
export class ProductRepository {
  #rows;
  readCount = 0;

  constructor(products) {
    this.#rows = new Map(products.map((p) => [p.sku, { ...p }]));
  }

  async findBySku(sku) {
    this.readCount += 1;
    const row = this.#rows.get(sku);
    return row ? { ...row } : null;
  }

  async updatePrice(sku, priceIdr) {
    const row = this.#rows.get(sku);
    if (!row) throw new Error(`Produk ${sku} tidak ditemukan`);
    row.priceIdr = priceIdr; // rupiah utuh (integer), bukan floating-point
    return { ...row };
  }
}
