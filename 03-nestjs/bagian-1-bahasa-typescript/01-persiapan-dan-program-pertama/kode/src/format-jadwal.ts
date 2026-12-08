// File: src/format-jadwal.ts
// Utilitas murni untuk memformat jadwal slot booking (dapat langsung dieksekusi Node.js 26).

export interface SlotBooking {
  readonly tenantSlug: string;
  readonly namaLayanan: string;
  readonly mulaiUtcIso: string;
  readonly tarifSen: number;
}

export function formatTarifRupiah(tarifSen: number): string {
  const rupiah = Math.trunc(tarifSen / 100);
  return `Rp ${rupiah.toLocaleString("id-ID")}`;
}

export function formatSlotWib(slot: SlotBooking): string {
  const waktu = new Date(slot.mulaiUtcIso);
  if (Number.isNaN(waktu.getTime())) {
    throw new RangeError(`Timestamp UTC tidak valid: ${slot.mulaiUtcIso}`);
  }
  const waktuWib = waktu.toLocaleString("id-ID", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `[${slot.tenantSlug}] ${slot.namaLayanan} · ${waktuWib} WIB · ${formatTarifRupiah(slot.tarifSen)}`;
}
