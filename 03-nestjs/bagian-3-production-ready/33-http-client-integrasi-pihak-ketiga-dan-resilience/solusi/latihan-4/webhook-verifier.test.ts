import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';
import test from 'node:test';

export function verifyAndDedupeWebhook(
  rawBody: string,
  signature: string,
  secret: string,
  eventKey: string,
  seen: Set<string>,
): 'ACCEPTED' | 'DUPLICATE' | 'UNAUTHORIZED' {
  const expected = createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(signature, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return 'UNAUTHORIZED';
  if (seen.has(eventKey)) return 'DUPLICATE';
  seen.add(eventKey);
  return 'ACCEPTED';
}

test('verifyAndDedupeWebhook menolak signature salah dan mendeteksi duplikat', () => {
  const seen = new Set<string>();
  const body = '{"orderId":"ORD-1"}';
  const sig = createHmac('sha256', 'sec').update(body).digest('hex');
  assert.equal(verifyAndDedupeWebhook(body, 'bad', 'sec', 'k1', seen), 'UNAUTHORIZED');
  assert.equal(verifyAndDedupeWebhook(body, sig, 'sec', 'k1', seen), 'ACCEPTED');
  assert.equal(verifyAndDedupeWebhook(body, sig, 'sec', 'k1', seen), 'DUPLICATE');
});
