import assert from 'node:assert/strict';
import { test } from 'node:test';

function maskSecret(secret: string): string {
  if (secret.length <= 4) return '****';
  return '*'.repeat(secret.length - 4) + secret.slice(-4);
}

test('BR-40: hanya 4 karakter terakhir secret gateway yang dikembalikan', () => {
  assert.equal(maskSecret('SB-Mid-server-9876'), '**************9876');
  assert.equal(maskSecret('1234'), '****');
});
