// File: src/tipe-dan-operator.ts
// Mendemonstrasikan const vs let, primitif JS + bigint, unknown vs any vs never,
// === vs ==, optional chaining (?.), nullish coalescing (?? vs ||), serta template literal.

export interface LayananSalon {
  readonly kode: string;
  readonly nama: string;
  readonly tarifSen: number;
  readonly metadata?: {
    readonly promoDiskonPersen?: number;
    readonly catatan?: string;
  };
}

export interface RingkasanBooking {
  readonly kode: string;
  readonly layanan: string;
  readonly tarifSen: number;
  readonly diskonPersen: number;
  readonly totalBayarSen: number;
  readonly catatan: string;
  readonly jadwalWib: string;
}

const FORMATTER_RUPIAH = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const FORMATTER_WIB = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  dateStyle: "medium",
  timeStyle: "short",
});

// Helper never: dipakai saat mencapai cabang yang secara logika/tipe mustahil terjadi
export function assertTidakTerjangkau(nilai: never): never {
  throw new Error(`Keadaan tidak terduga: ${String(nilai)}`);
}

// Memvalidasi input 'unknown' lebih dulu daripada menerima 'any'
export function parseBilanganBulatPositif(mentah: unknown, namaField: string): number {
  let nilaiAngka: number;
  if (typeof mentah === "number") {
    nilaiAngka = mentah;
  } else if (typeof mentah === "string" && mentah.trim() !== "") {
    nilaiAngka = Number(mentah.trim());
  } else {
    throw new TypeError(`${namaField} harus berupa angka atau teks numerik.`);
  }

  if (!Number.isSafeInteger(nilaiAngka) || nilaiAngka <= 0) {
    throw new RangeError(`${namaField} harus bilangan bulat positif aman.`);
  }
  return nilaiAngka;
}

// Wajib pakai nullish coalescing (??), bukan OR (||), agar nilai 0 tidak tertimpa default!
export function tentukanDiskonPersen(layanan: LayananSalon, overrideDiskon?: number): number {
  const kandidat = overrideDiskon ?? layanan.metadata?.promoDiskonPersen ?? 0;
  if (!Number.isInteger(kandidat) || kandidat < 0 || kandidat > 100) {
    throw new RangeError("Diskon persen harus integer antara 0 sampai 100.");
  }
  return kandidat;
}

export function hitungTagihanSen(
  layanan: LayananSalon,
  overrideDiskon: number | undefined,
  waktuUtcIso: string,
): RingkasanBooking {
  const waktuUtc = new Date(waktuUtcIso);
  if (Number.isNaN(waktuUtc.getTime())) {
    throw new RangeError("Timestamp booking UTC tidak valid.");
  }

  const diskonPersen = tentukanDiskonPersen(layanan, overrideDiskon);
  // Math.trunc memastikan pembagian uang dalam sen tetap integer utuh (bukan float sisa desimal)
  const potonganSen = Math.trunc((layanan.tarifSen * diskonPersen) / 100);
  const totalBayarSen = layanan.tarifSen - potonganSen;

  // Optional chaining (?.) + ?? memberi fallback aman bila metadata atau catatan null/undefined
  let catatan: string | undefined = layanan.metadata?.catatan;
  catatan ??= "Tidak ada catatan khusus";

  return {
    kode: layanan.kode,
    layanan: layanan.nama,
    tarifSen: layanan.tarifSen,
    diskonPersen,
    totalBayarSen,
    catatan,
    jadwalWib: `${FORMATTER_WIB.format(waktuUtc)} WIB`,
  };
}

// Memakai bigint ketika menjumlahkan akumulasi omzet sen berskala besar melampaui 9 kuadriliun sen
export function jumlahkanOmzetSen(daftarSen: readonly number[]): bigint {
  let total = 0n;
  for (const sen of daftarSen) {
    total += BigInt(sen);
  }
  return total;
}

export function formatRupiahDariSen(sen: number | bigint): string {
  const nilaiRupiah = typeof sen === "bigint" ? sen / 100n : Math.trunc(sen / 100);
  return FORMATTER_RUPIAH.format(nilaiRupiah);
}
