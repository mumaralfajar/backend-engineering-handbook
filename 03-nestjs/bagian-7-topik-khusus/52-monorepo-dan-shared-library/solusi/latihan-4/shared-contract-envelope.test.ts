import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

function isValidEnvelope(evt: Record<string, unknown>): boolean {
  return (
    typeof evt.eventId === 'string' &&
    evt.eventId.length >= 10 &&
    typeof evt.type === 'string' &&
    /^[a-z]+\.[a-z0-9.-]+$/.test(evt.type) &&
    typeof evt.version === 'number' &&
    evt.version >= 1 &&
    typeof evt.tenantId === 'string' &&
    evt.tenantId.length > 0
  );
}

describe('Latihan 4 — Shared Contract Envelope', () => {
  it('menerima envelope valid dan menolak versi atau type tidak valid', () => {
    assert.equal(
      isValidEnvelope({
        eventId: '01JF8Z6Q4M9W2C7T5R3N1K0BXA',
        type: 'booking.confirmed',
        version: 1,
        tenantId: 't-1',
      }),
      true,
    );
    assert.equal(isValidEnvelope({ eventId: 'short', type: 'BAD', version: 0, tenantId: '' }), false);
  });
});
