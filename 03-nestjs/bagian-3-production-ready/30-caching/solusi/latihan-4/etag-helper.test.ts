import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';

export function computeEtag(payload: unknown): string {
  return `"${createHash('sha256').update(JSON.stringify(payload)).digest('hex').slice(0, 16)}"`;
}

export function isNotModified(ifNoneMatch: string | undefined, etag: string): boolean {
  return Boolean(ifNoneMatch && ifNoneMatch === etag);
}

test('computeEtag deterministik dan cocok dengan If-None-Match', () => {
  const etag = computeEtag({ slots: ['10:00', '11:00'] });
  assert.equal(isNotModified(etag, etag), true);
  assert.equal(isNotModified('"other"', etag), false);
});
