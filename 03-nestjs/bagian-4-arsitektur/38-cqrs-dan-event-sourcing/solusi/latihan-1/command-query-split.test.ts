import assert from 'node:assert/strict';
import { test } from 'node:test';

const writeStore = new Map<string, number>();
const readView = new Map<string, number>();

function handleCreateCommand(tenantId: string, amount: number) {
  writeStore.set(tenantId, (writeStore.get(tenantId) ?? 0) + amount);
  readView.set(tenantId, (readView.get(tenantId) ?? 0) + 1);
}

function handleCountQuery(tenantId: string): number {
  return readView.get(tenantId) ?? 0;
}

test('command dan query terpisah menggunakan model masing-masing', () => {
  handleCreateCommand('ten-a', 50000);
  handleCreateCommand('ten-a', 75000);
  assert.equal(handleCountQuery('ten-a'), 2);
});
