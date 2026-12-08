// File: ticket-service.mjs
// Counter di luar service. Di production perannya dipegang database (sequence)
// atau Redis (INCR), yang menaikkan angka secara atomik.
export function createCounterStore() {
  const counters = new Map();
  return {
    async increment(key) {
      const next = (counters.get(key) ?? 0) + 1;
      counters.set(key, next);
      return next;
    },
  };
}

export function createTicketService({ counterStore, branch }) {
  return {
    takeNumber() {
      return counterStore.increment(`antrean:${branch}`);
    },
  };
}
