// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Ctor<T = object> = new (...args: any[]) => T;

export function denganTag<TBase extends Ctor>(Base: TBase) {
  return class extends Base {
    tagLabel(kode: string): string {
      return `[TAG:${kode}]`;
    }
  };
}

export class LayananStudioMini {
  readonly nama: string;

  constructor(nama: string) {
    this.nama = nama;
  }
}

export class StudioBertag extends denganTag(LayananStudioMini) {}

export interface Kalkulator {
  hitungSen(jam: number): number;
}

export class OrderKomposisi {
  readonly kalkulator: Kalkulator;

  constructor(kalkulator: Kalkulator) {
    this.kalkulator = kalkulator;
  }

  total(jam: number): number {
    return this.kalkulator.hitungSen(jam);
  }
}
