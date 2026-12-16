import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';

export function signDownloadUrl(key: string, expSec: number, secret: string): string {
  return createHmac('sha256', secret).update(`${key}:${expSec}`).digest('hex');
}

export function verifyDownloadUrl(key: string, expSec: number, sig: string, nowSec: number, secret: string): boolean {
  if (nowSec > expSec) return false;
  return signDownloadUrl(key, expSec, secret) === sig;
}

test('Signed URL sah sebelum 24 jam dan ditolak setelah kedaluwarsa', () => {
  const now = 1_796_000_000;
  const exp = now + 86_400;
  const sig = signDownloadUrl('t/salon-melati/exports/c1.json', exp, 'sec');
  assert.equal(verifyDownloadUrl('t/salon-melati/exports/c1.json', exp, sig, now + 3600, 'sec'), true);
  assert.equal(verifyDownloadUrl('t/salon-melati/exports/c1.json', exp, sig, exp + 1, 'sec'), false);
});
