import { pathToFileURL } from 'node:url';

export class AkunCli {
  readonly kode: string;
  #saldoSen: number;

  constructor(kode: string, saldoAwalSen: number) {
    if (kode.trim().length === 0) throw new Error('Kode wajib');
    if (!Number.isInteger(saldoAwalSen) || saldoAwalSen < 0) {
      throw new RangeError('Saldo awal wajib integer >= 0');
    }
    this.kode = kode.trim().toUpperCase();
    this.#saldoSen = saldoAwalSen;
  }

  get saldoSen(): number {
    return this.#saldoSen;
  }
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  const kode = process.argv[2] ?? '';
  const saldo = Number(process.argv[3] ?? '0');
  try {
    const akun = new AkunCli(kode, saldo);
    console.log(`AKUN_SAH kode=${akun.kode} saldoSen=${akun.saldoSen}`);
  } catch (err) {
    console.error((err as Error).message);
    process.exit(2);
  }
}
