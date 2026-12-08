// File: src/ringkasan-slot.ts
// Membaca argumen CLI (`--tenant <slug>`) dan menampilkan status kuota booking dengan exit code jelas.

import { formatSlotWib, type SlotBooking } from "./format-jadwal.ts";

const jadwalHariIni: readonly SlotBooking[] = [
  {
    tenantSlug: "salon-melati-rekaan",
    namaLayanan: "Potong & Styling",
    mulaiUtcIso: "2026-12-08T03:00:00Z",
    tarifSen: 15_000_000,
  },
  {
    tenantSlug: "studio-senja-rekaan",
    namaLayanan: "Sesi Foto Produk",
    mulaiUtcIso: "2026-12-08T06:30:00Z",
    tarifSen: 45_000_000,
  },
];

const argTenant = process.argv[2]?.trim().toLowerCase();
const hasil = argTenant
  ? jadwalHariIni.filter((s) => s.tenantSlug === argTenant)
  : jadwalHariIni;

if (hasil.length === 0) {
  console.error(`Tidak ada jadwal untuk tenant '${argTenant}'.`);
  process.exitCode = 1;
} else {
  for (const item of hasil) {
    console.log(formatSlotWib(item));
  }
}
