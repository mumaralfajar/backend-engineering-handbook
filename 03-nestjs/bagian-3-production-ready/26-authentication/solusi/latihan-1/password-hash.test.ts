import assert from 'node:assert/strict';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import test from 'node:test';

export function hashPassword(plain: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(plain: string, stored: string): boolean {
  const [algo, salt, expectedHex] = stored.split('$');
  if (algo !== 'scrypt' || !salt || !expectedHex) return false;
  const derived = scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

test('password hash menggunakan salt unik dan verifikasi constant-time lulus', () => {
  const h1 = hashPassword('KopiSusu2026!');
  const h2 = hashPassword('KopiSusu2026!');
  assert.notEqual(h1, h2);
  assert.equal(verifyPassword('KopiSusu2026!', h1), true);
  assert.equal(verifyPassword('Salah123!', h1), false);
});
