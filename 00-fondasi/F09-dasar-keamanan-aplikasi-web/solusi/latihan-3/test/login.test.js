import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hashPassword, preferredAlgorithm } from '../../../kode/src/password.js';
import { login, needsRehash } from '../src/login.js';

// Skenario ini membutuhkan Argon2 di node:crypto (Node.js 24.7 ke atas).
const skip = preferredAlgorithm !== 'argon2id' && 'Argon2 tidak tersedia';

test('hash scrypt lama diganti argon2id setelah login berhasil', { skip }, async () => {
  const user = { passwordHash: await hashPassword('kata-sandi-lama', 'scrypt') };
  assert.equal(await login(user, 'kata-sandi-lama'), true);
  assert.ok(user.passwordHash.startsWith('$argon2id$'));
  assert.equal(needsRehash(user.passwordHash), false);
  assert.equal(await login(user, 'kata-sandi-lama'), true);
});

test('password salah tidak mengubah hash', async () => {
  const before = await hashPassword('kata-sandi-lama', 'scrypt');
  const user = { passwordHash: before };
  assert.equal(await login(user, 'tebakan'), false);
  assert.equal(user.passwordHash, before);
});

test('parameter di bawah target perlu di-hash ulang', async () => {
  const current = await hashPassword('x');
  assert.equal(needsRehash(current), false);
  assert.equal(needsRehash(current.replace(/(m|ln)=\d+/, '$1=8')), true);
});
