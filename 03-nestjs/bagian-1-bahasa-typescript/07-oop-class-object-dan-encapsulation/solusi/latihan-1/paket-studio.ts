export class PaketStudio {
  static #totalPaket = 0;

  readonly kode: string;
  readonly durasiMenit: number;

  constructor(kode: string, durasiMenit: number) {
    if (durasiMenit <= 0) {
      throw new RangeError('Durasi wajib > 0 menit.');
    }
    this.kode = kode.trim().toUpperCase();
    this.durasiMenit = durasiMenit;
    PaketStudio.#totalPaket++;
  }

  static get totalPaketDibuat(): number {
    return PaketStudio.#totalPaket;
  }
}
