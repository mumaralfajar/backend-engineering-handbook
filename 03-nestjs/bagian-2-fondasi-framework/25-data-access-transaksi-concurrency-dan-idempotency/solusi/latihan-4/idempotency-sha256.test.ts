import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

export function hashPayload(payload: unknown): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

test('hashPayload deterministik untuk payload sama dan berbeda bila berubah', () => {
  const h1 = hashPayload({ slot: '10:00', staff: 'S1' });
  const h2 = hashPayload({ slot: '10:00', staff: 'S1' });
  const h3 = hashPayload({ slot: '11:00', staff: 'S1' });
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});
