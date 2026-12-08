// File: src/demo-queue.mjs
import { createBookingAsync, createBookingSync } from './booking.mjs';
import { createFakeEmail } from './fake-email.mjs';
import { createNotificationHandler } from './notification-handler.mjs';
import { createQueue } from './queue.mjs';

const booking = { id: 'bk-001', email: 'sari@example.com' };

console.log('== Sync, server email mati');
const syncDeps = { bookings: [], emailSender: createFakeEmail() };
syncDeps.emailSender.isDown = true;
try {
  await createBookingSync(syncDeps, booking);
} catch (error) {
  console.log(`request gagal: ${error.message}`);
}
console.log(`booking tersimpan: ${syncDeps.bookings.length} (padahal client melihat error)`);

console.log('\n== Async, server email mati');
const emailSender = createFakeEmail();
emailSender.isDown = true;
const queue = createQueue();
const response = await createBookingAsync({ bookings: [], queue }, booking);
console.log(`response: ${response.status}, message di queue: ${queue.size}`);

emailSender.isDown = false;
await queue.drain(createNotificationHandler({ emailSender }));
console.log(`email pulih, worker jalan: ${emailSender.sent.length} email terkirim`);

console.log('\n== Ack hilang: worker crash setelah email terkirim');
emailSender.sent.length = 0;
const handle = createNotificationHandler({ emailSender });
queue.publish({ id: 'evt-bk-002', bookingId: 'bk-002', email: 'budi@example.com' });
await queue.drain(async (message, attempt) => {
  await handle(message);
  if (attempt === 1) throw new Error('crash sebelum ack');
});
console.log(`email terkirim untuk satu booking: ${emailSender.sent.length}`);
