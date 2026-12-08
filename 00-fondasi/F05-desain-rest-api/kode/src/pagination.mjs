// File: src/pagination.mjs
import { badQuery } from './problem.mjs';

export function readInteger(params, name, { fallback, min, max }) {
  const raw = params.get(name);
  if (raw === null) return fallback;
  const value = /^\d+$/.test(raw) ? Number(raw) : Number.NaN;
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw badQuery(`Parameter ${name} harus bilangan bulat ${min} sampai ${max}.`);
  }
  return value;
}

export function paginateByOffset(items, { limit, offset }) {
  return {
    data: items.slice(offset, offset + limit),
    page: { limit, offset, total: items.length },
  };
}

// Cursor sengaja dibuat tidak terbaca sekilas (opaque) agar client tidak menyusunnya sendiri.
// Ini bukan enkripsi: jangan menaruh data rahasia di dalamnya.
export function encodeCursor({ createdAt, id }) {
  return Buffer.from(JSON.stringify([createdAt, id])).toString('base64url');
}

export function decodeCursor(cursor) {
  try {
    const [createdAt, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (typeof createdAt === 'string' && typeof id === 'string') return { createdAt, id };
  } catch {
    // jatuh ke error di bawah
  }
  throw badQuery('Parameter after bukan cursor yang valid.');
}

// Urutan: terbaru dulu. id menjadi tie-breaker bila createdAt sama.
export function newestFirst(a, b) {
  return b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id);
}

export function paginateByCursor(items, { limit, after }) {
  const sorted = [...items].sort(newestFirst);
  // "Ambil baris yang posisinya sesudah cursor", bukan "lewati N baris".
  const position = after ? decodeCursor(after) : null;
  const remaining = position ? sorted.filter((item) => newestFirst(item, position) > 0) : sorted;
  const data = remaining.slice(0, limit);
  const hasMore = remaining.length > limit;
  return {
    data,
    page: { limit, hasMore, nextCursor: hasMore ? encodeCursor(data.at(-1)) : null },
  };
}
