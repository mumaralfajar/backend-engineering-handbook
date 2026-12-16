import assert from 'node:assert/strict';
import test from 'node:test';

export function routeEventWithDlq(
  event: { id: string; valid: boolean },
  dlq: Array<{ id: string; reason: string }>,
): 'OK' | 'DLQ' {
  if (!event.valid) {
    dlq.push({ id: event.id, reason: 'Schema tidak valid' });
    return 'DLQ';
  }
  return 'OK';
}

test('routeEventWithDlq memindahkan event cacat ke DLQ', () => {
  const dlq: Array<{ id: string; reason: string }> = [];
  assert.equal(routeEventWithDlq({ id: 'e-bad', valid: false }, dlq), 'DLQ');
  assert.equal(dlq.length, 1);
});
