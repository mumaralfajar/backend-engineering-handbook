// File: idempotent-handler.mjs
// processedStore meniru tabel dengan unique constraint pada ID message.
export function createProcessedStore() {
  const ids = new Set();
  return {
    // true bila ID berhasil diklaim, false bila sudah pernah diklaim.
    async claim(id) {
      if (ids.has(id)) return false;
      ids.add(id);
      return true;
    },
    async release(id) {
      ids.delete(id);
    },
  };
}

export function createNotificationHandler({ emailSender, processedStore }) {
  return async function handle(message) {
    if (!(await processedStore.claim(message.id))) return; // duplikat: cukup ack

    try {
      await emailSender.send(message.email, `Booking ${message.bookingId} diterima`);
    } catch (error) {
      await processedStore.release(message.id); // agar retry masih bisa mengirim
      throw error;
    }
  };
}
