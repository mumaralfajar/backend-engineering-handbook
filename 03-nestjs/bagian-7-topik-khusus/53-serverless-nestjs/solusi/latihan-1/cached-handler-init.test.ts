import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

let bootCount = 0;
let cachedApp: Promise<{ ready: true }> | null = null;

function getHandler() {
  if (!cachedApp) {
    cachedApp = Promise.resolve().then(() => {
      bootCount++;
      return { ready: true as const };
    });
  }
  return cachedApp;
}

describe('Latihan 1 — Cached Handler Init', () => {
  it('hanya memanggil bootstrap sekali saat 10 request paralel tiba', async () => {
    await Promise.all(Array.from({ length: 10 }, () => getHandler()));
    assert.equal(bootCount, 1);
  });
});
