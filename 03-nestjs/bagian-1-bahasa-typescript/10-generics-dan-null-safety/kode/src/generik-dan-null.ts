// File: src/generik-dan-null.ts
// 1. Entitas domain salon-melati-rekaan & studio-senja-rekaan
export interface LayananTenant {
  readonly id: string;
  readonly nama: string;
  readonly hargaSen: number;
  readonly catatanKhusus?: string | null;
}

export interface BookingReguler {
  readonly jenis: 'REGULER';
  readonly pelanggan: string;
  readonly durasiMenit: number;
}

export interface BookingVip {
  readonly jenis: 'VIP';
  readonly pelanggan: string;
  readonly ruangPrivat: string;
  readonly bonusMinuman: string | null;
}

export type BookingSlot = BookingReguler | BookingVip;

// 2. Generic interface + class + method dengan constraint & keyof
export interface ResponKatalog<T> {
  readonly ok: boolean;
  readonly data: T;
}

export class GudangCache<K extends string | number, V> {
  readonly #peta = new Map<K, V>();

  simpan(kunci: K, nilai: V): void {
    this.#peta.set(kunci, nilai);
  }

  ambil(kunci: K): V | undefined {
    return this.#peta.get(kunci);
  }
}

export function ambilProperti<T, K extends keyof T>(objek: T, kunci: K): T[K] {
  return objek[kunci];
}

// 3. Utility types + Mapped type + Conditional type dasar
export type PembaruanLayananDto = Partial<Pick<LayananTenant, 'nama' | 'hargaSen' | 'catatanKhusus'>>;
export type RingkasanPublikLayanan = Omit<LayananTenant, 'catatanKhusus'>;
export type TarifPerTenant = Record<'salon-melati-rekaan' | 'studio-senja-rekaan', number>;

export type SnapshotBeku<T> = {
  readonly [K in keyof T]: T[K];
};

export type EkstrakIsi<T> = T extends ReadonlyArray<infer U> ? U : T;

// 4. Null safety (strictNullChecks): ?? vs || + optional chaining
export function hitungDurasiEfektif(durasiInput: number | null | undefined, cadangan: number): number {
  // '??' hanya mengganti null/undefined, tidak membuang angka 0 yang sah seperti operator '||'
  return durasiInput ?? cadangan;
}

export function formatCatatanAman(layanan: LayananTenant | undefined): string {
  return layanan?.catatanKhusus?.trim() ?? 'TANPA_CATATAN';
}

// 5. Type narrowing: unknown, custom type guard (is), dan exhaustiveness never
export function adalahBookingVip(nilai: unknown): nilai is BookingVip {
  if (typeof nilai !== 'object' || nilai === null) {
    return false;
  }
  const kandidat = nilai as Record<string, unknown>;
  return (
    kandidat['jenis'] === 'VIP' &&
    typeof kandidat['pelanggan'] === 'string' &&
    typeof kandidat['ruangPrivat'] === 'string'
  );
}

export function pastikanTuntas(tidakTerduga: never): never {
  throw new Error(`Varian booking tidak dikenal: ${JSON.stringify(tidakTerduga)}`);
}

export function deskripsiBooking(booking: BookingSlot): string {
  switch (booking.jenis) {
    case 'REGULER':
      return `REG:${booking.pelanggan} (${booking.durasiMenit}m)`;
    case 'VIP': {
      const bonus = booking.bonusMinuman ?? 'Teh Hangat Standar';
      return `VIP:${booking.pelanggan} @ ${booking.ruangPrivat} [${bonus}]`;
    }
    default:
      return pastikanTuntas(booking);
  }
}
