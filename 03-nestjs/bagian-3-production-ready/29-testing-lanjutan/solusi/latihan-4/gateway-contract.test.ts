import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

export function verifyMidtransWebhookContract(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string,
  signatureKey: string,
): boolean {
  const expected = createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');
  return expected === signatureKey;
}

test('contract verifier memeriksa SHA-512 persis dengan string gross_amount', () => {
  const sig = createHash('sha512').update('ORD-120056000.00srv-key').digest('hex');
  assert.equal(verifyMidtransWebhookContract('ORD-1', '200', '56000.00', 'srv-key', sig), true);
  assert.equal(verifyMidtransWebhookContract('ORD-1', '200', '56000', 'srv-key', sig), false);
});
