// File: solusi/latihan-2/src/hitung-diskon.ts
// Menghitung tarif booking setelah diskon dalam satuan sen integer (bebas floating-point drift).

import { pathToFileURL } from "node:url";

export interface HasilDiskon {
  readonly tarifAwalSen: number;
  readonly potonganSen: number;
  readonly tarifAkhirSen: number;
}

export function hitungDiskonBooking(tarifAwalSen: number, diskonPersen: number): HasilDiskon {
  if (!Number.isInteger(tarifAwalSen) || tarifAwalSen < 0) {
    throw new RangeError("Tarif awal (sen) harus bilangan bulat >= 0.");
  }
  if (!Number.isInteger(diskonPersen) || diskonPersen < 0 || diskonPersen > 100) {
    throw new RangeError("Diskon persen harus bilangan bulat 0..100.");
  }
  const potonganSen = Math.trunc((tarifAwalSen * diskonPersen) / 100);
  return {
    tarifAwalSen,
    potonganSen,
    tarifAkhirSen: tarifAwalSen - potonganSen,
  };
}

function jalankanCli(): void {
  const tarifArg = process.argv[2];
  const diskonArg = process.argv[3];
  if (!tarifArg || !diskonArg) {
    console.error("Pemakaian: node src/hitung-diskon.ts <tarifRupiah> <diskonPersen>");
    process.exitCode = 1;
    return;
  }

  const tarifRupiah = Number(tarifArg);
  const diskonPersen = Number(diskonArg);
  if (!Number.isFinite(tarifRupiah) || !Number.isInteger(tarifRupiah)) {
    console.error("Error: tarifRupiah harus bilangan bulat.");
    process.exitCode = 1;
    return;
  }

  try {
    const hasil = hitungDiskonBooking(tarifRupiah * 100, diskonPersen);
    console.log(`Tarif awal : Rp ${Math.trunc(hasil.tarifAwalSen / 100).toLocaleString("id-ID")}`);
    console.log(`Potongan   : Rp ${Math.trunc(hasil.potonganSen / 100).toLocaleString("id-ID")}`);
    console.log(`Total bayar: Rp ${Math.trunc(hasil.tarifAkhirSen / 100).toLocaleString("id-ID")}`);
  } catch (err: unknown) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  jalankanCli();
}
