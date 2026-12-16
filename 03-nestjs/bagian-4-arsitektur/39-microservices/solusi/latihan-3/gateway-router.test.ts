import assert from 'node:assert/strict';
import { test } from 'node:test';

function routeTarget(path: string): string {
  if (path.startsWith('/v1/billing')) return 'billing-service';
  if (path.startsWith('/v1/notifications')) return 'notification-service';
  return 'core-booking-api';
}

test('API Gateway merutekan request ke service tujuan yang tepat', () => {
  assert.equal(routeTarget('/v1/billing/invoices'), 'billing-service');
  assert.equal(routeTarget('/v1/bookings/123'), 'core-booking-api');
});
