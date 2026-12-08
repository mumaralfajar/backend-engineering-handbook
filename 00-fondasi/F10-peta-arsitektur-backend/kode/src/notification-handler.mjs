// File: src/notification-handler.mjs
// Versi naif: belum idempotent. Diperbaiki di latihan 4.
export function createNotificationHandler({ emailSender }) {
  return async function handle(message) {
    await emailSender.send(message.email, `Booking ${message.bookingId} diterima`);
  };
}
