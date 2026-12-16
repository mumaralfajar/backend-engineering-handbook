import assert from 'node:assert/strict';
import { test } from 'node:test';

function isAllowedImport(fromModule: string, importSpec: string): boolean {
  if (importSpec.includes('/internal/') && importSpec.startsWith('..')) {
    return false;
  }
  return fromModule.length > 0;
}

test('guard menolak impor langsung ke folder internal modul lain', () => {
  assert.equal(isAllowedImport('booking', '../billing/index.js'), true);
  assert.equal(isAllowedImport('booking', '../billing/internal/store.js'), false);
});
