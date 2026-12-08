import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, preferredAlgorithm, verifyPassword } from '../src/password.js';

for (const algorithm of new Set([preferredAlgorithm, 'scrypt'])) {
  test(`${algorithm}: password benar diterima, salah ditolak`, async () => {
    const stored = await hashPassword('rahasia-panjang-sekali', algorithm);
    assert.ok(stored.startsWith(`$${algorithm}$`));
    assert.equal(await verifyPassword('rahasia-panjang-sekali', stored), true);
    assert.equal(await verifyPassword('rahasia-panjang-sekalI', stored), false);
  });
}

test('password sama menghasilkan hash berbeda karena salt', async () => {
  assert.notEqual(await hashPassword('sama'), await hashPassword('sama'));
});

test('hash yang rusak ditolak tanpa exception', async () => {
  assert.equal(await verifyPassword('x', 'bukan-hash'), false);
});
