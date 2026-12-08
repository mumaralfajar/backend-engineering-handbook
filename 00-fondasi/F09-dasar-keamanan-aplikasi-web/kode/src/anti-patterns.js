// File: kode/src/anti-patterns.js
// Contoh buruk yang SENGAJA SALAH (nama berawalan bad), kecuali isAllowed sebagai perbaikannya.
import { createHash } from 'node:crypto';

export function badPasswordHash(password) {
  return createHash('sha256').update(password).digest('hex');
}

export function badReadUser(token) {
  // Payload dipercaya tanpa memeriksa signature.
  return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
}

export function badGetInvoice(invoices, user, invoiceId) {
  if (!user) return { status: 401 };
  // Sudah login dianggap berhak atas invoice mana pun.
  return { status: 200, body: invoices.get(invoiceId) };
}

export async function badIsAllowed(checkPermission, user) {
  try {
    return await checkPermission(user);
  } catch {
    return true; // fail open: saat pemeriksaan rusak, semua orang lolos
  }
}

export async function isAllowed(checkPermission, user) {
  try {
    return (await checkPermission(user)) === true;
  } catch (error) {
    console.error('pemeriksaan izin gagal:', error.message);
    return false; // fail closed
  }
}
