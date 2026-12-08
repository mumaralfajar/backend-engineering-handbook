import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signJwt, verifyJwt } from '../src/jwt.js';

const secret = 'secret-khusus-test-minimal-32-byte!!';
const expected = { issuer: 'https://auth.example.com', audience: 'toko-api', now: 1000 };
const claims = { sub: 'user-17', iss: expected.issuer, aud: expected.audience };
const sign = (extra = {}) => signJwt({ ...claims, ...extra }, secret, { now: 1000, expiresInSeconds: 60 });

test('token sah diterima', () => {
  assert.equal(verifyJwt(sign(), secret, expected).sub, 'user-17');
});

test('token kedaluwarsa ditolak', () => {
  assert.throws(() => verifyJwt(sign(), secret, { ...expected, now: 1060 }), /kedaluwarsa/);
});

test('issuer dan audience diperiksa', () => {
  assert.throws(() => verifyJwt(sign({ iss: 'https://lain.test' }), secret, expected), /issuer/);
  assert.throws(() => verifyJwt(sign({ aud: 'api-lain' }), secret, expected), /audience/);
});

test('alg none ditolak', () => {
  const header = Buffer.from('{"alg":"none"}').toString('base64url');
  const payload = sign().split('.')[1];
  assert.throws(() => verifyJwt(`${header}.${payload}.`, secret, expected), /algoritma/);
});

test('payload yang diubah ditolak', () => {
  const [header, , signature] = sign().split('.');
  const payload = Buffer.from(JSON.stringify({ ...claims, role: 'admin', exp: 9999 })).toString('base64url');
  assert.throws(() => verifyJwt(`${header}.${payload}.${signature}`, secret, expected), /signature/);
});

test('secret pendek ditolak', () => {
  assert.throws(() => signJwt(claims, 'rahasia'), /terlalu pendek/);
});
