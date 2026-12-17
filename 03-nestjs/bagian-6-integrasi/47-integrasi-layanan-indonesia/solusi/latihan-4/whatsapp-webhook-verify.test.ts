import assert from 'node:assert/strict';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { describe, it } from 'node:test';

function verifyChallenge(mode: string, token: string, expectedToken: string, challenge: string): string | null {
  if (mode !== 'subscribe' || token !== expectedToken) return null;
  return challenge;
}

function verifyWhatsAppPost(rawBody: Buffer, signatureHeader: string, appSecret: string): boolean {
  if (!signatureHeader.startsWith('sha256=')) return false;
  const provided = Buffer.from(signatureHeader.slice(7).toLowerCase(), 'utf8');
  const expected = Buffer.from(createHmac('sha256', appSecret).update(rawBody).digest('hex'), 'utf8');
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

describe('Latihan 4 — WhatsApp Webhook Verify', () => {
  it('memverifikasi GET challenge dan POST HMAC-SHA256 raw body', () => {
    assert.equal(verifyChallenge('subscribe', 'tkn', 'tkn', '12345'), '12345');
    assert.equal(verifyChallenge('subscribe', 'bad', 'tkn', '12345'), null);

    const raw = Buffer.from('{"entry":[{"id":"waba-1"}]}', 'utf8');
    const sig = `sha256=${createHmac('sha256', 'app-sec').update(raw).digest('hex')}`;
    assert.equal(verifyWhatsAppPost(raw, sig, 'app-sec'), true);
    assert.equal(verifyWhatsAppPost(raw, 'sha256=deadbeef', 'app-sec'), false);
  });
});
