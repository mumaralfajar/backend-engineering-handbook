// File: src/model-booking.ts
// interface: cocok untuk kontrak object yang bisa diperluas atau di-implement class
export interface RingkasanTagihanDto {
  readonly kodeBooking: string;
  readonly tenant: string;
  readonly totalSen: number;
}

// type alias: cocok untuk union, tuple, dan pemetaan tipe non-object
export type JenisTenant = 'salon-melati-rekaan' | 'studio-senja-rekaan';

const rupiahFormatter = new Intl.NumberFormat('id-ID');

export function formatRupiahDariSen(nilaiSen: number): string {
  return `Rp ${rupiahFormatter.format(Math.round(nilaiSen / 100))}`;
}

// Class dengan field eksplisit (wajib pada mode erasableSyntaxOnly), getter/setter, dan #private
export class AkunDepositLayanan {
  static #jumlahAkun = 0;

  readonly kode: string;
  readonly tenant: JenisTenant;
  // modifier 'private' TypeScript hanya ada di compile time -> masih terlihat di Object.keys
  private labelCompileTime: string;
  // '#saldoSen' ECMAScript private sungguhan -> tersembunyi penuh di runtime Node.js
  #saldoSen: number;

  constructor(kode: string, tenant: JenisTenant, saldoAwalSen: number, label: string) {
    if (saldoAwalSen < 0) {
      throw new RangeError('Saldo awal tidak boleh negatif.');
    }
    this.kode = kode.trim().toUpperCase();
    this.tenant = tenant;
    this.labelCompileTime = label;
    this.#saldoSen = saldoAwalSen;
    AkunDepositLayanan.#jumlahAkun++;
  }

  static buatStandar(kode: string, tenant: JenisTenant): AkunDepositLayanan {
    return new AkunDepositLayanan(kode, tenant, 100_000_00, 'Reguler');
  }

  static get jumlahAkunDibuat(): number {
    return AkunDepositLayanan.#jumlahAkun;
  }

  get saldoSen(): number {
    return this.#saldoSen;
  }

  get label(): string {
    return this.labelCompileTime;
  }

  set label(nilaiBaru: string) {
    const bersih = nilaiBaru.trim();
    if (bersih.length === 0) {
      throw new Error('Label akun tidak boleh kosong.');
    }
    this.labelCompileTime = bersih;
  }

  topUp(tambahSen: number): void {
    if (!Number.isInteger(tambahSen) || tambahSen <= 0) {
      throw new RangeError('Nominal top-up harus integer sen positif.');
    }
    this.#saldoSen += tambahSen;
  }

  cobaPotongTagihan(tagihanSen: number): boolean {
    if (!Number.isInteger(tagihanSen) || tagihanSen <= 0) {
      return false;
    }
    if (this.#saldoSen < tagihanSen) {
      return false;
    }
    this.#saldoSen -= tagihanSen;
    return true;
  }

  keDto(kodeBooking: string): RingkasanTagihanDto {
    return {
      kodeBooking,
      tenant: this.tenant,
      totalSen: this.#saldoSen,
    };
  }
}

// Perbandingan object literal + pure function untuk DTO polos tanpa state internal tersembunyi
export function buatRingkasanTanpaClass(
  kodeBooking: string,
  tenant: JenisTenant,
  tarifDasarSen: number,
  diskonSen: number,
): RingkasanTagihanDto {
  const finalSen = Math.max(0, tarifDasarSen - diskonSen);
  return { kodeBooking, tenant, totalSen: finalSen };
}
