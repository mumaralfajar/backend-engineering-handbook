import assert from 'node:assert/strict';
import { AsyncLocalStorage } from 'node:async_hooks';
import { describe, it } from 'node:test';

const als = new AsyncLocalStorage<{ tenantId: string }>();

async function handleRequest(tenantId: string, delayMs: number): Promise<string | undefined> {
  return als.run({ tenantId }, async () => {
    await new Promise((r) => setTimeout(r, delayMs));
    return als.getStore()?.tenantId;
  });
}

describe('Latihan 2 — CLS Tenant Context', () => {
  it('menjaga isolasi tenantId di dua eksekusi async yang tumpang tindih', async () => {
    const [a, b] = await Promise.all([
      handleRequest('tenant-A', 20),
      handleRequest('tenant-B', 5),
    ]);
    assert.equal(a, 'tenant-A');
    assert.equal(b, 'tenant-B');
  });
});
