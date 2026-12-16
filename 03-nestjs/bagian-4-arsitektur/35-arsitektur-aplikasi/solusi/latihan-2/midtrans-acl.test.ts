import assert from 'node:assert/strict';
import { test } from 'node:test';

function toMidtransAmount(idr: bigint): string {
  return `${idr.toString()}.00`;
}

function fromMidtransAmount(raw: string): bigint {
  return BigInt(raw.split('.')[0]);
}

test('ACL mengonversi rupiah bigint <-> string gateway sesuai BR-30', () => {
  assert.equal(toMidtransAmount(56000n), '56000.00');
  assert.equal(fromMidtransAmount('56000.00'), 56000n);
});
