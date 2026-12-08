import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { test } from 'node:test';
import { decrypt, encrypt } from '../src/aes-gcm.js';
import {
  createEncryptionKeys,
  createSigningKeys,
  openWith,
  sealFor,
  signText,
  verifyText,
} from '../src/asymmetric.js';
import { signMessage, verifyMessage } from '../src/hmac.js';

test('HMAC menolak pesan, signature, atau secret yang berbeda', () => {
  const signature = signMessage('amount=100', 'secret-a');
  assert.equal(verifyMessage('amount=100', signature, 'secret-a'), true);
  assert.equal(verifyMessage('amount=900', signature, 'secret-a'), false);
  assert.equal(verifyMessage('amount=100', signature, 'secret-b'), false);
  assert.equal(verifyMessage('amount=100', 'pendek', 'secret-a'), false);
});

test('AES-GCM mengembalikan plaintext dan memakai IV baru', () => {
  const key = randomBytes(32);
  const first = encrypt('nomor rekening 000-111', key, 'user-17');
  assert.notEqual(first, encrypt('nomor rekening 000-111', key, 'user-17'));
  assert.equal(decrypt(first, key, 'user-17'), 'nomor rekening 000-111');
});

test('AES-GCM menolak ciphertext yang diubah, key salah, dan context salah', () => {
  const key = randomBytes(32);
  const sealed = encrypt('data', key, 'user-17');
  const [iv, tag, ciphertext] = sealed.split('.');
  const bytes = Buffer.from(ciphertext, 'base64url');
  bytes[0] ^= 1;
  assert.throws(() => decrypt(`${iv}.${tag}.${bytes.toString('base64url')}`, key, 'user-17'));
  assert.throws(() => decrypt(sealed, randomBytes(32), 'user-17'));
  assert.throws(() => decrypt(sealed, key, 'user-99'));
});

test('RSA-OAEP: hanya private key yang membuka', () => {
  const { publicKey, privateKey } = createEncryptionKeys();
  assert.equal(openWith(privateKey, sealFor(publicKey, 'halo')), 'halo');
});

test('Ed25519: signature gagal bila teks diubah', () => {
  const { publicKey, privateKey } = createSigningKeys();
  const signature = signText(privateKey, 'rilis-1.0');
  assert.equal(verifyText(publicKey, 'rilis-1.0', signature), true);
  assert.equal(verifyText(publicKey, 'rilis-1.1', signature), false);
});
