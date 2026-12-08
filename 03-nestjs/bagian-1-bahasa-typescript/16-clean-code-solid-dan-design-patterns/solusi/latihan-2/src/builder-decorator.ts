export interface PaketReservasi {
  readonly id: string;
  readonly hargaSen: number;
}

export class BuilderPaket {
  #id = '';
  #hargaSen = 0;

  denganId(id: string): this {
    this.#id = id;
    return this;
  }

  denganHargaSen(sen: number): this {
    this.#hargaSen = sen;
    return this;
  }

  build(): PaketReservasi {
    if (!this.#id || this.#hargaSen <= 0) {
      throw new Error('ID dan harga sen wajib valid.');
    }
    return { id: this.#id, hargaSen: this.#hargaSen };
  }
}

export function denganCapWaktu(fn: (p: PaketReservasi) => string): (p: PaketReservasi) => string {
  return (p) => `AUDIT->${fn(p)}`;
}
