import { pathToFileURL } from 'node:url';

export interface StrategiHitung {
  potong(totalSen: number): number;
}

const PETA_STRATEGI: Record<string, StrategiHitung> = {
  DISKON10: { potong: (t) => Math.round(t * 0.1) },
  PROMO20K: { potong: () => 20_000_00 },
};

export function jalankanStrategi(nama: string, totalSen: number): number | null {
  const s = PETA_STRATEGI[nama.trim().toUpperCase()];
  if (!s || !Number.isInteger(totalSen) || totalSen < 0) return null;
  return Math.max(0, totalSen - s.potong(totalSen));
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  const mode = (process.argv[2] ?? '').trim().toUpperCase();
  const total = Number(process.argv[3] ?? '0');
  const hasil = jalankanStrategi(mode, total);
  if (hasil === null) {
    console.error(`Strategi atau nominal tidak valid: '${mode}'`);
    process.exit(2);
  }
  console.log(`HASIL strategi=${mode} totalAkhirSen=${hasil}`);
}
