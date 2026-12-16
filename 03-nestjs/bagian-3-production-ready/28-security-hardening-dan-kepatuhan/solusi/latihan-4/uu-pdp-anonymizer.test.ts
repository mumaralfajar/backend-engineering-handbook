import assert from 'node:assert/strict';
import test from 'node:test';

export function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return '***';
  return `${local.slice(0, 2)}***@${domain}`;
}

export function anonymizeCustomerPii(customer: { id: string; name: string; email: string; phone: string }) {
  return {
    ...customer,
    name: 'Pelanggan Terhapus',
    email: `deleted-${customer.id}@anonim.antrerapi.test`,
    phone: '0000000000',
  };
}

test('maskEmail dan anonymizeCustomerPii menyamarkan PII sesuai UU PDP', () => {
  assert.equal(maskEmail('budi@contoh.test'), 'bu***@contoh.test');
  const anon = anonymizeCustomerPii({
    id: 'cust-9',
    name: 'Budi Santoso',
    email: 'budi@contoh.test',
    phone: '081299998888',
  });
  assert.equal(anon.name, 'Pelanggan Terhapus');
  assert.equal(anon.phone, '0000000000');
});
