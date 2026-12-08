// File: src/ticket-counter.mjs
// Bahan latihan 3: nomor antrean disimpan di memory instance (stateful).
export function createTicketService() {
  let last = 0;
  return {
    async takeNumber() {
      last += 1;
      return last;
    },
  };
}
