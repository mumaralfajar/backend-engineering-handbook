import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';

test('event bus internal memutus ketergantungan dua arah antarmodul', () => {
  const bus = new EventEmitter();
  const notified: string[] = [];
  bus.on('booking.confirmed', (id: string) => notified.push(id));
  bus.emit('booking.confirmed', 'bk-77');
  assert.deepEqual(notified, ['bk-77']);
});
