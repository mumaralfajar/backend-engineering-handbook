import assert from 'node:assert/strict';
import { test } from 'node:test';

function isExpandOnlySql(sql: string): boolean {
  return !/\b(DROP\s+COLUMN|RENAME\s+COLUMN)\b/i.test(sql);
}

test('Migrasi aktif menolak DROP COLUMN dan menerima ADD COLUMN nullable', () => {
  assert.equal(isExpandOnlySql('ALTER TABLE tenants ADD COLUMN phone_e164 TEXT NULL;'), true);
  assert.equal(isExpandOnlySql('ALTER TABLE tenants DROP COLUMN phone;'), false);
});
