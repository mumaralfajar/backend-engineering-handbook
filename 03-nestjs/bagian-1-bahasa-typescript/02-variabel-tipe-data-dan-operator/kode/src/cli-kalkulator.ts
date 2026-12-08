// File: src/cli-kalkulator.ts
// Mendemonstrasikan pembacaan input via process.argv atau node:readline/promises,
// konversi ke integer sen, serta template literal ringkasan booking salon-melati-rekaan.

import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import {
  formatRupiahDariSen,
  hitungTagihanSen,
  parseBilanganBulatPositif,
  type LayananSalon,
} from "./tipe-dan-operator.ts";

async function bacaInput(): Promise<{
  nama: string;
  tarifRupiah: string;
  diskonRaw: string | undefined;
  waktuUtc: string;
}> {
  const args = process.argv.slice(2);
  if (args.length >= 2) {
    return {
      nama: args[0],
      tarifRupiah: args[1],
      diskonRaw: args[2],
      waktuUtc: args[3] ?? "2026-12-10T03:00:00Z",
    };
  }

  const rl = createInterface({ input: stdin, output: stdout });
  try {
    let nama = "";
    let tarifRupiah = "";
    let diskonStr = "";
    let waktuStr = "";

    if (stdin.isTTY) {
      nama = (await rl.question("Nama layanan  : ")).trim();
      tarifRupiah = (await rl.question("Tarif (Rp)    : ")).trim();
      diskonStr = (await rl.question("Diskon (%)    : ")).trim();
      waktuStr = (await rl.question("Waktu UTC ISO : ")).trim();
    } else {
      const baris: string[] = [];
      for await (const line of rl) {
        baris.push(line.trim());
      }
      nama = baris[0] ?? "";
      tarifRupiah = baris[1] ?? "";
      diskonStr = baris[2] ?? "";
      waktuStr = baris[3] ?? "";
    }

    return {
      nama,
      tarifRupiah,
      diskonRaw: diskonStr === "" ? undefined : diskonStr,
      waktuUtc: waktuStr === "" ? "2026-12-10T03:00:00Z" : waktuStr,
    };
  } finally {
    rl.close();
  }
}

async function main(): Promise<void> {
  const input = await bacaInput();
  const namaLayanan = input.nama.trim() || "Creambath Melati";
  const tarifRupiah = parseBilanganBulatPositif(input.tarifRupiah, "Tarif (Rp)");

  let overrideDiskon: number | undefined;
  if (input.diskonRaw !== undefined && input.diskonRaw !== "") {
    const angka = Number(input.diskonRaw);
    if (!Number.isInteger(angka)) {
      throw new TypeError("Diskon (%) harus bilangan bulat.");
    }
    overrideDiskon = angka;
  }

  const layanan: LayananSalon = {
    kode: "SLN-01",
    nama: namaLayanan,
    tarifSen: tarifRupiah * 100,
    metadata: { promoDiskonPersen: 10 },
  };

  const hasil = hitungTagihanSen(layanan, overrideDiskon, input.waktuUtc);

  console.log(`=== Ringkasan Layanan · salon-melati-rekaan ===
Kode     : ${hasil.kode}
Layanan  : ${hasil.layanan}
Jadwal   : ${hasil.jadwalWib}
Tarif    : ${formatRupiahDariSen(hasil.tarifSen)}
Diskon   : ${hasil.diskonPersen}%
Catatan  : ${hasil.catatan}
Total    : ${formatRupiahDariSen(hasil.totalBayarSen)}`);
}

try {
  await main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
