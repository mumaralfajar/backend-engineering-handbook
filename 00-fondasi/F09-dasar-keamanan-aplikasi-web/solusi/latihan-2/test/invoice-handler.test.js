import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getInvoice } from '../src/invoice-handler.js';

const invoices = new Map([
  ['INV-1', { id: 'INV-1', tenantId: 't1', ownerId: 'u1', total: 150000 }],
]);
const owner = { id: 'u1', tenantId: 't1', role: 'customer' };
const other = { id: 'u2', tenantId: 't1', role: 'customer' };

test('anonim mendapat 401', () => {
  assert.equal(getInvoice(invoices, null, 'INV-1').status, 401);
});

test('pemilik mendapat 200', () => {
  assert.equal(getInvoice(invoices, owner, 'INV-1').status, 200);
});

test('pengguna lain tidak bisa membedakan invoice orang dan invoice yang tidak ada', () => {
  const forbidden = getInvoice(invoices, other, 'INV-1');
  assert.equal(forbidden.status, 404);
  assert.deepEqual(forbidden, getInvoice(invoices, other, 'INV-999'));
});
