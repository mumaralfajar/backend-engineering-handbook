import assert from 'node:assert/strict';
import { test } from 'node:test';

const queue: string[] = [];
const delivered: string[] = [];

function emit(msg: string, natsOnline: boolean) {
  queue.push(msg);
  if (natsOnline) {
    while (queue.length > 0) delivered.push(queue.shift()!);
  }
}

test('outbox menampung event saat notification-service offline lalu mengirim saat online', () => {
  emit('ntf-1', false);
  assert.equal(delivered.length, 0);
  emit('ntf-2', true);
  assert.deepEqual(delivered, ['ntf-1', 'ntf-2']);
});
