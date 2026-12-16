import assert from 'node:assert/strict';
import test from 'node:test';

export function relayPendingEvents(
  rows: Array<{ id: string; status: 'PENDING' | 'PUBLISHED' }>,
): string[] {
  const sent: string[] = [];
  for (const row of rows) {
    if (row.status === 'PENDING') {
      row.status = 'PUBLISHED';
      sent.push(row.id);
    }
  }
  return sent;
}

test('relayPendingEvents hanya mengirim event PENDING dan menandainya PUBLISHED', () => {
  const rows: Array<{ id: string; status: 'PENDING' | 'PUBLISHED' }> = [
    { id: 'e1', status: 'PUBLISHED' },
    { id: 'e2', status: 'PENDING' },
  ];
  assert.deepEqual(relayPendingEvents(rows), ['e2']);
  assert.deepEqual(relayPendingEvents(rows), []);
});
