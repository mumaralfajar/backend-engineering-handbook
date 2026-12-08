import assert from 'node:assert/strict';
import { test } from 'node:test';
import { badGetInvoice, badIsAllowed, badPasswordHash, badReadUser, isAllowed } from '../src/anti-patterns.js';

test('SHA-256 polos: password sama menghasilkan hash sama', () => {
  assert.equal(badPasswordHash('123456'), badPasswordHash('123456'));
});

test('tanpa verifikasi, token buatan sendiri dipercaya', () => {
  const payload = Buffer.from('{"sub":"user-17","role":"admin"}').toString('base64url');
  assert.equal(badReadUser(`x.${payload}.x`).role, 'admin');
});

test('tanpa authorization, invoice orang lain terbaca', () => {
  const invoices = new Map([['INV-1', { ownerId: 'u1' }]]);
  assert.equal(badGetInvoice(invoices, { id: 'u2' }, 'INV-1').status, 200);
});

test('fail open meloloskan, fail closed menolak', async (t) => {
  t.mock.method(console, 'error', () => {});
  const broken = async () => {
    throw new Error('service izin mati');
  };
  assert.equal(await badIsAllowed(broken, {}), true);
  assert.equal(await isAllowed(broken, {}), false);
});
