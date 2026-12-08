// File: solusi/latihan-4/expiring-store.mjs
import { createIdempotencyStore } from '../../kode/src/idempotency.mjs';

// Membungkus store bawaan dan menambahkan masa berlaku. clock di-inject agar bisa diuji.
export function createExpiringStore({ ttlMs, clock = Date.now }) {
  const inner = createIdempotencyStore();
  const expiresAt = new Map();

  return {
    begin(key, fingerprint) {
      if (expiresAt.has(key) && clock() >= expiresAt.get(key)) {
        inner.release(key);
        expiresAt.delete(key);
      }
      return inner.begin(key, fingerprint);
    },
    complete(key, response) {
      inner.complete(key, response);
      // Hitungan mundur mulai saat selesai: request yang masih berjalan tidak ikut kedaluwarsa.
      expiresAt.set(key, clock() + ttlMs);
    },
    release(key) {
      inner.release(key);
      expiresAt.delete(key);
    },
  };
}

// Di API sungguhan, identitas ini berasal dari token yang sudah diverifikasi,
// bukan dari header yang bisa diisi bebas oleh client.
export const scopeByClient = (req) => req.headers['x-client-id'] ?? 'anonim';
