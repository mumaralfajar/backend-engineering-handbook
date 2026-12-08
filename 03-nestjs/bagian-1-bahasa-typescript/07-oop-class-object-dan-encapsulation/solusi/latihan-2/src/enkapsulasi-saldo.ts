export class DompetSalon {
  #saldoSen: number;
  private catatanCompileTime: string;

  constructor(saldoAwalSen: number, catatan: string) {
    if (saldoAwalSen < 0) throw new RangeError('Saldo negatif');
    this.#saldoSen = saldoAwalSen;
    this.catatanCompileTime = catatan;
  }

  get saldoSen(): number {
    return this.#saldoSen;
  }

  set catatan(teks: string) {
    if (teks.trim().length === 0) throw new Error('Catatan kosong');
    this.catatanCompileTime = teks.trim();
  }

  get catatan(): string {
    return this.catatanCompileTime;
  }
}
