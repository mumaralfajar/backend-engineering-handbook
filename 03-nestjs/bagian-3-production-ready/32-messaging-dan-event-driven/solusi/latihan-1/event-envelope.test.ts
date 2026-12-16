import assert from 'node:assert/strict';
import test from 'node:test';

export function createEventEnvelope(
  eventId: string,
  type: string,
  tenantId: string,
  payload: Record<string, unknown>,
) {
  return {
    eventId,
    type,
    version: 1,
    tenantId,
    occurredAt: new Date().toISOString(),
    payload,
  };
}

test('createEventEnvelope menghasilkan struktur event standar AntreRapi', () => {
  const env = createEventEnvelope('evt-1', 'booking.confirmed', 'salon-melati', { bookingId: 'bkg-1' });
  assert.equal(env.version, 1);
  assert.equal(env.tenantId, 'salon-melati');
  assert.equal(env.type, 'booking.confirmed');
});
