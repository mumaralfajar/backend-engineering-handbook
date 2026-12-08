// File: src/polimorfisme-layanan.ts
const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahDariSen(nilaiSen: number): string {
  return `Rp ${rupiahFormatter.format(Math.round(nilaiSen / 100))}`;
}

export interface StrategiDiskon {
  readonly nama: string;
  hitungPotonganSen(subtotalSen: number): number;
}

export interface PencatatLog {
  catat(pesan: string): void;
}

// 1. Abstract class + extends + super + method overriding
export abstract class LayananDasar {
  readonly kode: string;
  readonly tarifDasarSen: number;

  constructor(kode: string, tarifDasarSen: number) {
    this.kode = kode.trim().toUpperCase();
    this.tarifDasarSen = tarifDasarSen;
  }

  abstract hitungTarifSen(durasiJam: number): number;

  ringkas(durasiJam: number): string {
    return `${this.kode}: ${formatRupiahDariSen(this.hitungTarifSen(durasiJam))}`;
  }
}

export class LayananSalon extends LayananDasar {
  readonly biayaBahanSen: number;

  constructor(kode: string, tarifDasarSen: number, biayaBahanSen: number) {
    super(kode, tarifDasarSen);
    this.biayaBahanSen = biayaBahanSen;
  }

  override hitungTarifSen(durasiJam: number): number {
    return this.tarifDasarSen * durasiJam + this.biayaBahanSen;
  }
}

export class LayananStudio extends LayananDasar {
  constructor(kode: string, tarifDasarSen: number) {
    super(kode, tarifDasarSen);
  }

  override hitungTarifSen(durasiJam: number): number {
    // Diskon blok waktu bila menyewa >= 3 jam
    const mentah = this.tarifDasarSen * durasiJam;
    return durasiJam >= 3 ? Math.round(mentah * 0.9) : mentah;
  }
}

// 2. Class resmi memakai 'implements' vs duck typing via object literal polos
export class DiskonPersenTetap implements StrategiDiskon {
  readonly nama: string;
  readonly persen: number;

  constructor(nama: string, persen: number) {
    this.nama = nama;
    this.persen = persen;
  }

  hitungPotonganSen(subtotalSen: number): number {
    return Math.round((subtotalSen * this.persen) / 100);
  }
}

// Duck typing / structural typing: object literal ini langsung cocok tipe StrategiDiskon tanpa 'implements'!
export const promoAkhirPekan: StrategiDiskon = {
  nama: 'Promo-Akhir-Pekan',
  hitungPotonganSen(subtotalSen: number): number {
    return subtotalSen >= 300_000_00 ? 50_000_00 : 0;
  },
};

// 3. Mixin berjenis aman untuk menyisipkan kemampuan audit tanpa inheritance dalam
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Konstruktor<T = object> = new (...args: any[]) => T;

export function denganJejakAudit<TBase extends Konstruktor>(Base: TBase) {
  return class extends Base {
    readonly versiAudit = 'v1';

    formatAudit(aksi: string): string {
      return `[AUDIT:${this.versiAudit}] ${aksi}`;
    }
  };
}

export class LayananStudioBeraudit extends denganJejakAudit(LayananStudio) {}

// 4. Composition over inheritance: KalkulatorTagihan merakit interface strategi + logger
export class KalkulatorTagihan {
  readonly diskon: StrategiDiskon;
  readonly logger: PencatatLog;

  constructor(diskon: StrategiDiskon, logger: PencatatLog) {
    this.diskon = diskon;
    this.logger = logger;
  }

  hitungFinalSen(layanan: LayananDasar, durasiJam: number): number {
    const kotor = layanan.hitungTarifSen(durasiJam);
    const potongan = this.diskon.hitungPotonganSen(kotor);
    const final = Math.max(0, kotor - potongan);
    this.logger.catat(`${layanan.kode}|${this.diskon.nama}|${final}`);
    return final;
  }
}
