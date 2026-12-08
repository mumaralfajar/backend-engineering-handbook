// File: solusi/latihan-1/kartu-slot.ts
// Solusi Latihan 1: skrip tunggal dengan type annotation yang dieksekusi langsung di Node.js 26.

export interface KartuSlot {
  readonly kodeSlot: string;
  readonly namaLayanan: string;
  readonly hargaSen: number;
  readonly tersedia: boolean;
}

export function formatKartuSlot(slot: KartuSlot): string {
  const hargaRupiah = Math.trunc(slot.hargaSen / 100).toLocaleString("id-ID");
  const status = slot.tersedia ? "TERSEDIA" : "PENUH";
  return `${slot.kodeSlot} | ${slot.namaLayanan} | Rp ${hargaRupiah} [${status}]`;
}

const contohSlot: KartuSlot = {
  kodeSlot: "SLT-001",
  namaLayanan: "Konsultasi Desain",
  hargaSen: 25_000_000,
  tersedia: true,
};

console.log(formatKartuSlot(contohSlot));
