import assert from 'node:assert/strict';
import { test } from 'node:test';

const tableOwners: Record<string, string> = {
  bookings: 'booking',
  invoices: 'billing',
  subscriptions: 'billing',
};

function canQueryTable(moduleName: string, tableName: string): boolean {
  return tableOwners[tableName] === moduleName;
}

test('setiap modul hanya boleh meng-query tabel miliknya sendiri', () => {
  assert.equal(canQueryTable('booking', 'bookings'), true);
  assert.equal(canQueryTable('booking', 'invoices'), false);
});
