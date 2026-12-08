// File: kode/src/hmac.js
import { createHmac, timingSafeEqual } from 'node:crypto';

export function signMessage(message, secret) {
  return createHmac('sha256', secret).update(message).digest('hex');
}

export function verifyMessage(message, signature, secret) {
  const expected = Buffer.from(signMessage(message, secret));
  const received = Buffer.from(String(signature));
  // timingSafeEqual melempar error bila panjangnya beda, jadi cek panjang dulu.
  return received.length === expected.length && timingSafeEqual(received, expected);
}
