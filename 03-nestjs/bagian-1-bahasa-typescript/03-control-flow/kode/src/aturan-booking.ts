// File: src/aturan-booking.ts
// Mendemonstrasikan if/else & ternary, switch exhaustive dengan never,
// bahaya truthy/falsy pada angka 0, for...of vs for...in, while, do-while, break, continue, dan guard clause.

export type MetodeBayar = "QRIS" | "VIRTUAL_ACCOUNT" | "TUNAI";

export interface SlotAntrean {
  readonly idSlot: string;
  readonly layanan: string;
  readonly durasiMenit: number;
  readonly tarifSen: number;
  readonly dibatalkan: boolean;
}

export interface HasilValidasiBooking {
  readonly disetujui: boolean;
  readonly alasan: string;
}

function assertMetodeMustahil(metode: never): never {
  throw new TypeError(`Metode pembayaran tidak didukung: ${String(metode)}`);
}

// 1. Guard clause: menolak kondisi invalid sejak baris atas alih-alih bersarang if dalam if
export function validasiBookingMasuk(
  tenantSlug: string | undefined,
  durasiMenit: number,
  dpSen: number,
): HasilValidasiBooking {
  if (tenantSlug === undefined || tenantSlug.trim() === "") {
    return { disetujui: false, alasan: "DITOLAK: slug tenant wajib diisi." };
  }
  if (!Number.isSafeInteger(durasiMenit) || durasiMenit <= 0 || durasiMenit > 480) {
    return { disetujui: false, alasan: "DITOLAK: durasi slot wajib 1..480 menit." };
  }
  // Wajib pakai cek eksplisit >= 0, bukan !dpSen karena 0 bersifat falsy di JavaScript!
  if (!Number.isSafeInteger(dpSen) || dpSen < 0) {
    return { disetujui: false, alasan: "DITOLAK: nominal DP tidak boleh negatif." };
  }

  return { disetujui: true, alasan: "DISETUJUI" };
}

// 2. Exhaustive switch pada string literal union + helper never + ternary
export function hitungBiayaAdminSen(metode: MetodeBayar, tarifSen: number): number {
  switch (metode) {
    case "QRIS":
      return Math.trunc((tarifSen * 7) / 1000); // 0.7% biaya MDR QRIS
    case "VIRTUAL_ACCOUNT":
      return tarifSen >= 20_000_000 ? 0 : 400_000; // ternary: gratis admin VA untuk >= Rp 200rb
    case "TUNAI":
      return 0;
    default:
      return assertMetodeMustahil(metode);
  }
}

// 3. for...of dengan continue (skip batal) & break (berhenti saat kuota menit studio habis)
export function susunJadwalShift(
  antrean: readonly SlotAntrean[],
  kapasitasShiftMenit: number,
): { terpilih: SlotAntrean[]; dilewati: string[]; terhentiDi?: string; totalMenit: number } {
  const terpilih: SlotAntrean[] = [];
  const dilewati: string[] = [];
  let terhentiDi: string | undefined;
  let totalMenit = 0;

  for (const slot of antrean) {
    if (slot.dibatalkan) {
      dilewati.push(slot.idSlot);
      continue;
    }
    if (totalMenit + slot.durasiMenit > kapasitasShiftMenit) {
      terhentiDi = slot.idSlot;
      break;
    }
    totalMenit += slot.durasiMenit;
    terpilih.push(slot);
  }

  return { terpilih, dilewati, terhentiDi, totalMenit };
}

// 4. Menghitung ringkasan indeks label memakai for klasik dan batas retry memakai while / do-while
export function hitungRetryKonfirmasi(suksesPadaPercobaanKe: number): number {
  let percobaan = 0;
  const maksRetry = 3;
  let berhasil = false;

  do {
    percobaan++;
    if (percobaan === suksesPadaPercobaanKe) {
      berhasil = true;
    }
  } while (!berhasil && percobaan < maksRetry);

  return percobaan;
}

// Contoh pembeda for...of vs for...in untuk metadata object (bukan untuk iterasi array)
export function daftarLabelMetadata(meta: Readonly<Record<string, string>>): string[] {
  const hasil: string[] = [];
  for (const kunci in meta) {
    if (Object.hasOwn(meta, kunci)) {
      hasil.push(`${kunci}=${meta[kunci]}`);
    }
  }
  return hasil;
}
