import { pathToFileURL } from 'node:url';

export type HasilPesan =
  | { readonly ok: true; readonly sisa: number }
  | { readonly ok: false; readonly kode: string };

export function pesanSlot(sisaSlot: number, durasiMenit: number): HasilPesan {
  if (!Number.isInteger(sisaSlot) || !Number.isInteger(durasiMenit) || durasiMenit <= 0) {
    return { ok: false, kode: 'INPUT_INVALID' };
  }
  if (sisaSlot <= 0) return { ok: false, kode: 'SLOT_PENUH' };
  return { ok: true, sisa: sisaSlot - 1 };
}

const isMain =
  process.argv[1] !== undefined &&
  pathToFileURL(process.argv[1]).href === import.meta.url;

if (isMain) {
  const sisa = Number(process.argv[2] ?? '0');
  const durasi = Number(process.argv[3] ?? '0');
  const res = pesanSlot(sisa, durasi);
  if (!res.ok) {
    console.error(`GAGAL kode=${res.kode}`);
    process.exit(2);
  }
  console.log(`RESERVASI_OK sisa=${res.sisa}`);
}
