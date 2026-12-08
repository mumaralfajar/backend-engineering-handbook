// File: src/pola-desain.ts
// 1. SOLID (OCP, DIP) + Passport-Style Strategy + Factory
export interface StrategiAuth {
  readonly skema: string;
  validasiKredensial(token: string): boolean;
}

export class StrategiJwt implements StrategiAuth {
  readonly skema = 'JWT';
  validasiKredensial(token: string): boolean {
    return token.startsWith('JWT-') && token.length > 8;
  }
}

export class StrategiApiKey implements StrategiAuth {
  readonly skema = 'API_KEY';
  validasiKredensial(token: string): boolean {
    return token.startsWith('KEY-') && token.length >= 10;
  }
}

export function buatStrategiAuth(jenis: 'jwt' | 'api-key'): StrategiAuth {
  switch (jenis) {
    case 'jwt':
      return new StrategiJwt();
    case 'api-key':
      return new StrategiApiKey();
  }
}

export interface StrategiDiskonLayanan {
  hitungDiskonSen(subtotalSen: number): number;
}

export const diskonStandar: StrategiDiskonLayanan = {
  hitungDiskonSen: () => 0,
};

export const diskonPaketDuo: StrategiDiskonLayanan = {
  hitungDiskonSen: (subtotalSen) => Math.round((subtotalSen * 15) / 100),
};

// 2. Builder (objek immutable tervalidasi untuk salon & studio)
export interface BookingLayanan {
  readonly kode: string;
  readonly merek: 'salon-melati-rekaan' | 'studio-senja-rekaan';
  readonly subtotalSen: number;
  readonly catatan: string;
}

export class BuilderBooking {
  #kode = '';
  #merek: 'salon-melati-rekaan' | 'studio-senja-rekaan' = 'salon-melati-rekaan';
  #subtotalSen = 0;
  #catatan = 'Standar';

  denganKode(kode: string): this {
    this.#kode = kode;
    return this;
  }

  untukMerek(merek: 'salon-melati-rekaan' | 'studio-senja-rekaan'): this {
    this.#merek = merek;
    return this;
  }

  denganSubtotalSen(sen: number): this {
    this.#subtotalSen = sen;
    return this;
  }

  denganCatatan(catatan: string): this {
    this.#catatan = catatan;
    return this;
  }

  build(): BookingLayanan {
    if (!this.#kode.trim()) {
      throw new Error('Kode booking wajib diisi.');
    }
    if (!Number.isInteger(this.#subtotalSen) || this.#subtotalSen <= 0) {
      throw new RangeError('Subtotal sen harus integer positif.');
    }
    return {
      kode: this.#kode,
      merek: this.#merek,
      subtotalSen: this.#subtotalSen,
      catatan: this.#catatan,
    };
  }
}

// 3. Adapter + Functional Decorator + Observer + Facade
export interface GatewayNotifikasi {
  kirim(idPelanggan: string, isi: string): string;
}

export class GatewaySmsLama {
  dispatchText(phone: string, text: string): string {
    return `SMS[${phone}]:${text}`;
  }
}

export class AdaptorSmsGateway implements GatewayNotifikasi {
  readonly #smsLama: GatewaySmsLama;

  constructor(smsLama: GatewaySmsLama) {
    this.#smsLama = smsLama;
  }

  kirim(idPelanggan: string, isi: string): string {
    return this.#smsLama.dispatchText(idPelanggan, isi);
  }
}

export function denganAuditLog(
  gateway: GatewayNotifikasi,
  jejak: string[],
): GatewayNotifikasi {
  return {
    kirim(idPelanggan, isi) {
      const hasil = gateway.kirim(idPelanggan, isi);
      jejak.push(`LOG:${hasil}`);
      return hasil;
    },
  };
}

export type PendengarReservasi = (kode: string, totalSen: number) => void;

export class BusEventReservasi {
  readonly #pendengar: PendengarReservasi[] = [];

  berlangganan(fn: PendengarReservasi): void {
    this.#pendengar.push(fn);
  }

  terbitkan(kode: string, totalSen: number): void {
    for (const fn of this.#pendengar) {
      fn(kode, totalSen);
    }
  }
}

export class FasadReservasi {
  readonly #notif: GatewayNotifikasi;
  readonly #bus: BusEventReservasi;

  constructor(notif: GatewayNotifikasi, bus: BusEventReservasi) {
    this.#notif = notif;
    this.#bus = bus;
  }

  selesaikan(
    booking: BookingLayanan,
    diskon: StrategiDiskonLayanan,
  ): { totalSen: number; buktiKirim: string } {
    const potonganSen = diskon.hitungDiskonSen(booking.subtotalSen);
    const totalSen = booking.subtotalSen - potonganSen;
    const buktiKirim = this.#notif.kirim(booking.kode, `TOTAL=${totalSen}`);
    this.#bus.terbitkan(booking.kode, totalSen);
    return { totalSen, buktiKirim };
  }
}

// 4. Template Method
export abstract class AlurCheckoutTemplate {
  jalankan(kode: string): string {
    return `${this.header()} -> ${this.prosesInti(kode)} -> ${this.footer()}`;
  }

  protected header(): string {
    return 'MULAI';
  }

  protected abstract prosesInti(kode: string): string;

  protected footer(): string {
    return 'SELESAI';
  }
}

export class CheckoutStudioTemplate extends AlurCheckoutTemplate {
  protected override prosesInti(kode: string): string {
    return `KUNCI_SLOT(${kode})`;
  }
}

// 5. Chain of Responsibility (Middleware / NestJS Guard Pipeline)
export interface KonteksRequest {
  readonly token: string;
  readonly merek: string;
}

export type MiddlewareStep = (ctx: KonteksRequest, next: () => string) => string;

export function jalankanPipeline(
  steps: readonly MiddlewareStep[],
  ctx: KonteksRequest,
  handlerAkhir: (ctx: KonteksRequest) => string,
): string {
  let rantai: () => string = () => handlerAkhir(ctx);
  for (let i = steps.length - 1; i >= 0; i--) {
    const stepSaatIni = steps[i];
    const lanjut = rantai;
    rantai = () => stepSaatIni(ctx, lanjut);
  }
  return rantai();
}
