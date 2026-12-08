// File: src/queue.mjs
// Queue di memory untuk belajar. Broker sungguhan menyimpan message di luar proses.
export function createQueue({ maxAttempts = 3 } = {}) {
  const pending = [];
  const deadLetters = [];

  return {
    deadLetters,
    get size() {
      return pending.length;
    },
    publish(message) {
      pending.push({ message, attempt: 0 });
    },
    // Handler yang selesai tanpa error dianggap ack. Handler yang melempar error
    // membuat message diantrekan ulang, sampai batas percobaan lalu masuk DLQ.
    async drain(handler) {
      while (pending.length > 0) {
        const delivery = pending.shift();
        delivery.attempt += 1;
        try {
          await handler(delivery.message, delivery.attempt);
        } catch {
          if (delivery.attempt >= maxAttempts) deadLetters.push(delivery.message);
          else pending.push(delivery);
        }
      }
    },
  };
}
