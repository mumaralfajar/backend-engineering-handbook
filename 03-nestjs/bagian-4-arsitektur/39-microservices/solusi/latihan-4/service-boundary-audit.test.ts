import assert from 'node:assert/strict';
import { test } from 'node:test';

const dbSchemas: Record<string, string> = {
  'core-booking-api': 'booking_db',
  'billing-service': 'billing_db',
  'notification-service': 'notif_db',
};

test('setiap microservice memiliki penyimpanan data terisolasi', () => {
  const unique = new Set(Object.values(dbSchemas));
  assert.equal(unique.size, Object.keys(dbSchemas).length);
});
