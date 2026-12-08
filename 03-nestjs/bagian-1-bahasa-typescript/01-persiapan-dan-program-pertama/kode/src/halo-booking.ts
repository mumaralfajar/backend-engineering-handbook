// File: src/halo-booking.ts
// Jalankan langsung tanpa build step lewat type stripping Node.js 26: node src/halo-booking.ts

import { formatSlotWib, type SlotBooking } from "./format-jadwal.ts";

const slotContoh: SlotBooking = {
  tenantSlug: "salon-melati-rekaan",
  namaLayanan: "Potong & Styling",
  mulaiUtcIso: "2026-12-08T07:00:00Z",
  tarifSen: 15_000_000, // Rp 150.000 disimpan dalam minor unit sen (integer!)
};

console.log("=== Pratinjau Jadwal SaaS Booking ===");
console.log(formatSlotWib(slotContoh));
console.log(`Node.js runtime : ${process.version}`);
