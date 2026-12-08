// File: src/koleksi-booking.ts
export type StatusBooking = 'MENUNGGU' | 'TERKONFIRMASI' | 'BATAL';

// Tuple berlabel readonly: [kodeLayanan, tarifSen, durasiMenit]
export type SlotLayananTuple = readonly [
  kodeLayanan: string,
  tarifSen: number,
  durasiMenit: number,
];

export interface EntriBooking {
  readonly id: string;
  readonly tenant: string;
  readonly kodeLayanan: string;
  readonly status: StatusBooking;
}

export const LABEL_STATUS: Readonly<Record<StatusBooking, string>> = {
  MENUNGGU: 'Menunggu konfirmasi',
  TERKONFIRMASI: 'Sudah terjadwal',
  BATAL: 'Dibatalkan',
} as const;

export const JAM_BUKA_STANDAR = ['09:00', '11:00', '14:00', '16:00'] as const;

const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahDariSen(nilaiSen: number): string {
  const rupiah = Math.round(nilaiSen / 100);
  return `Rp ${rupiahFormatter.format(rupiah)}`;
}

// 1. Non-mutating toSorted() mencegah mutasi array asli dan jebakan urut leksikografis
export function urutkanTarifTanpaMutasi(
  tarifList: readonly number[],
): readonly number[] {
  return tarifList.toSorted((a, b) => a - b);
}

// 2. Object literal vs Map untuk key dinamis pengguna
export function ujiJebakanObjectVsMap(
  entri: readonly (readonly [string, number])[],
  kunciBerbahaya: string,
): {
  readonly objectLiteralKenaProto: boolean;
  readonly mapAmanKetemu: boolean;
  readonly mapUkuran: number;
} {
  const dictObjek: Record<string, number> = {};
  const mapAman = new Map<string, number>();

  for (const [k, v] of entri) {
    dictObjek[k] = v;
    mapAman.set(k, v);
  }

  return {
    objectLiteralKenaProto: kunciBerbahaya in dictObjek,
    mapAmanKetemu: mapAman.has(kunciBerbahaya),
    mapUkuran: mapAman.size,
  };
}

// 3. Set untuk deduplikasi dan irisan layanan antar cabang
export function analisisSetLayanan(
  layananMelati: readonly string[],
  layananSenja: readonly string[],
): {
  readonly unikMelati: readonly string[];
  readonly tersediaDiKeduanya: readonly string[];
} {
  const setMelati = new Set(layananMelati);
  const setSenja = new Set(layananSenja);

  const irisan: string[] = [];
  for (const kode of setMelati) {
    if (setSenja.has(kode)) {
      irisan.push(kode);
    }
  }

  return {
    unikMelati: [...setMelati].toSorted(),
    tersediaDiKeduanya: irisan.toSorted(),
  };
}

// 4. WeakMap: metadata sesi terikat siklus hidup objek (GC-friendly)
const metaRequestMap = new WeakMap<EntriBooking, { readonly prioritasVip: boolean }>();

export function tandaiPrioritasBooking(
  booking: EntriBooking,
  prioritasVip: boolean,
): void {
  metaRequestMap.set(booking, { prioritasVip });
}

export function cekPrioritasBooking(booking: EntriBooking): boolean {
  return metaRequestMap.get(booking)?.prioritasVip ?? false;
}

// 5. Partial<Record<StatusBooking, number>> untuk ringkasan status
export function hitungRingkasanStatus(
  daftar: readonly EntriBooking[],
): Partial<Record<StatusBooking, number>> {
  const rekap: Partial<Record<StatusBooking, number>> = {};
  for (const item of daftar) {
    rekap[item.status] = (rekap[item.status] ?? 0) + 1;
  }
  return rekap;
}

// 6. Perbandingan langkah Big-O: O(n^2) nested find vs O(n) Map lookup
export function bandingkanBigOBooking(
  katalog: readonly SlotLayananTuple[],
  antreanKode: readonly string[],
): {
  readonly langkahNestedLoop: number;
  readonly langkahMapIndex: number;
  readonly totalSen: number;
} {
  let langkahNested = 0;
  for (const kodeCari of antreanKode) {
    for (const [kode] of katalog) {
      langkahNested++;
      if (kode === kodeCari) break;
    }
  }

  const indeksKatalog = new Map<string, number>();
  let langkahMap = 0;
  for (const [kode, tarifSen] of katalog) {
    indeksKatalog.set(kode, tarifSen);
  }

  let totalSen = 0;
  for (const kodeCari of antreanKode) {
    langkahMap++;
    totalSen += indeksKatalog.get(kodeCari) ?? 0;
  }

  return {
    langkahNestedLoop: langkahNested,
    langkahMapIndex: langkahMap,
    totalSen,
  };
}
