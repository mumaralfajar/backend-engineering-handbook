// File: test/queue.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { createBookingAsync, createBookingSync } from '../src/booking.mjs';
import { createFakeEmail } from '../src/fake-email.mjs';
import { createNotificationHandler } from '../src/notification-handler.mjs';
import { createQueue } from '../src/queue.mjs';

const booking = { id: 'bk-001', email: 'sari@example.com' };

test('sync: email mati membuat request gagal', async () => {
  const emailSender = createFakeEmail();
  emailSender.isDown = true;
  await assert.rejects(createBookingSync({ bookings: [], emailSender }, booking));
});

test('async: booking berhasil walaupun email mati', async () => {
  const queue = createQueue();
  const response = await createBookingAsync({ bookings: [], queue }, booking);
  assert.equal(response.status, 201);
  assert.equal(queue.size, 1);
});

test('message yang selalu gagal berakhir di DLQ setelah 3 percobaan', async () => {
  const queue = createQueue({ maxAttempts: 3 });
  let attempts = 0;
  queue.publish({ id: 'evt-1' });
  await queue.drain(async () => {
    attempts += 1;
    throw new Error('selalu gagal');
  });
  assert.equal(attempts, 3);
  assert.deepEqual(queue.deadLetters, [{ id: 'evt-1' }]);
});

test('handler naif mengirim dua email bila message dikirim ulang', async () => {
  const emailSender = createFakeEmail();
  const handle = createNotificationHandler({ emailSender });
  const message = { id: 'evt-1', bookingId: 'bk-001', email: 'sari@example.com' };
  await handle(message);
  await handle(message);
  assert.equal(emailSender.sent.length, 2);
});
