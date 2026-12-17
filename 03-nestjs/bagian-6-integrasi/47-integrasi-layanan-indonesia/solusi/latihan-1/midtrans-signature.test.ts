import assert from 'node:assert/strict';
import { createHash, timingSafeEqual } from 'node:crypto';
import { describe, it } from 'node:test';

function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmountExact: string,
  serverKey: string,
  providedSignature: string,
): boolean {
  const expected = createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmountExact}${serverKey}`, 'utf8')
    .digest('hex');
  const a = Buffer.from(providedSignature.toLowerCase(), 'utf8');
  const b = Buffer.from(expected.toLowerCase(), 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

describe('Latihan 1 — Midtrans Signature', () => {
  it('menerima signature valid dengan format gross_amount persis dan menolak format yang diubah', () => {
    const serverKey = 'SB-Mid-server-key-test';
    const validSig = createHash('sha512')
      .update(`INV-0120056000.00${serverKey}`, 'utf8')
      .digest('hex');

    assert.equal(verifyMidtransSignature('INV-01', '200', '56000.00', serverKey, validSig), true);
    assert.equal(verifyMidtransSignature('INV-01', '200', '56000', serverKey, validSig), false);
  });
});
