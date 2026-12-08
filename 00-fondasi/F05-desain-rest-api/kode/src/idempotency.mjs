// File: src/idempotency.mjs
import { createHash } from 'node:crypto';
import { ProblemError } from './problem.mjs';

export const fingerprintOf = (raw) => createHash('sha256').update(raw).digest('hex');

// Draft IETF menulis nilai header sebagai string berkutip. Mock ini menerima dengan atau tanpa kutip.
export function readIdempotencyKey(req) {
  const key = (req.headers['idempotency-key'] ?? '').trim().replace(/^"(.*)"$/, '$1');
  if (key.length === 0 || key.length > 200) {
    throw new ProblemError(400, 'idempotency-key-required', 'Idempotency-Key wajib',
      'Kirim header Idempotency-Key berisi ID unik (1 sampai 200 karakter), misalnya UUID.');
  }
  return key;
}

// Versi memory untuk belajar: hilang saat restart dan tidak dibagi antar-instance.
export function createIdempotencyStore() {
  const records = new Map();
  return {
    // Cek dan reservasi terjadi tanpa await di antaranya, sehingga atomic di satu proses Node.js.
    begin(key, fingerprint) {
      const record = records.get(key);
      if (!record) {
        records.set(key, { fingerprint, response: null });
        return { state: 'new' };
      }
      if (record.fingerprint !== fingerprint) return { state: 'mismatch' };
      if (!record.response) return { state: 'in-progress' };
      return { state: 'replay', response: record.response };
    },
    complete(key, response) {
      records.get(key).response = response;
    },
    release(key) {
      records.delete(key);
    },
  };
}
