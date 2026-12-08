export abstract class PaketDasar {
  readonly nama: string;

  constructor(nama: string) {
    this.nama = nama;
  }

  abstract tarifSen(): number;
}

export class PaketPotong extends PaketDasar {
  readonly tambahanMaskerSen: number;

  constructor(nama: string, tambahanMaskerSen: number) {
    super(nama);
    this.tambahanMaskerSen = tambahanMaskerSen;
  }

  override tarifSen(): number {
    return 100_000_00 + this.tambahanMaskerSen;
  }
}
