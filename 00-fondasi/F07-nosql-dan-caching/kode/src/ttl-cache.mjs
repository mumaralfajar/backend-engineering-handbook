// File: src/ttl-cache.mjs
// Cache in-memory dengan TTL, meniru perilaku GET, SET ... EX, dan DEL di Redis.
export class TtlCache {
  #entries = new Map();
  #clock;

  // clock di-inject dari luar agar test bisa "memajukan waktu" tanpa menunggu.
  constructor({ clock = () => Date.now() } = {}) {
    this.#clock = clock;
  }

  get(key) {
    const entry = this.#entries.get(key);
    if (entry === undefined) return undefined;

    if (this.#clock() >= entry.expiresAt) {
      this.#entries.delete(key); // dibuang saat diakses (lazy expiration)
      return undefined;
    }
    // Kembalikan salinan, supaya pemanggil tidak bisa mengubah isi cache diam-diam.
    return structuredClone(entry.value);
  }

  set(key, value, ttlMs) {
    if (!Number.isInteger(ttlMs) || ttlMs <= 0) {
      throw new RangeError('ttlMs harus bilangan bulat positif');
    }
    this.#entries.set(key, {
      value: structuredClone(value),
      expiresAt: this.#clock() + ttlMs,
    });
  }

  delete(key) {
    return this.#entries.delete(key);
  }
}
