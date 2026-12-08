import assert from 'node:assert/strict';
import { test } from 'node:test';
import { signJwt } from '../../../kode/src/jwt.js';
import { inspectJwt } from '../src/inspect.js';

test('isi JWT terbaca tanpa secret', () => {
  const token = signJwt({ sub: 'user-17', email: 'sari@example.com' }, 'secret-khusus-test-minimal-32-byte!!');
  const result = inspectJwt(token);
  assert.equal(result.header.alg, 'HS256');
  assert.equal(result.payload.email, 'sari@example.com');
  assert.equal(result.verified, false);
});

test('string tanpa tiga bagian ditolak', () => {
  assert.throws(() => inspectJwt('abc.def'), /tiga bagian/);
});
