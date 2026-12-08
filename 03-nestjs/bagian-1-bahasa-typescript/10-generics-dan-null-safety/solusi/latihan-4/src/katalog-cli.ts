import { fileURLToPath } from 'node:url';

const TARIF: Readonly<Record<string, number>> = {
  'MLT-CUT': 125_000,
  'SNJ-POT': 300_000,
};

export function cariTarifSen(kode: string | undefined): number | null {
  if (!kode || kode.trim() === '') {
    return null;
  }
  const kunci = kode.trim().toUpperCase();
  return Object.hasOwn(TARIF, kunci) ? TARIF[kunci] : null;
}

const isEntrypoint = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isEntrypoint) {
  const tarif = cariTarifSen(process.argv[2]);
  if (tarif === null) {
    console.error(`LAYANAN_TIDAK_ADA=${process.argv[2] ?? ''}`);
    process.exit(2);
  }
  console.log(`TARIF_OK=${tarif}`);
}
