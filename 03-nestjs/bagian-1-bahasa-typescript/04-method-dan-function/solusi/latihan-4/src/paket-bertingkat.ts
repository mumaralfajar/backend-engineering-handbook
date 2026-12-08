export interface ItemPaketBertingkat {
  readonly nama: string;
  readonly tarifSen: number;
  readonly menit: number;
  readonly anak?: readonly ItemPaketBertingkat[];
}

export interface RingkasanPaketRekursif {
  readonly totalSen: number;
  readonly totalMenit: number;
  readonly jumlahItem: number;
}

export function hitungPaketBertingkat(
  node: ItemPaketBertingkat,
  kedalaman = 0,
  maksKedalaman = 5,
): RingkasanPaketRekursif {
  if (kedalaman > maksKedalaman) {
    throw new RangeError(`Kedalaman paket melampaui batas aman ${maksKedalaman}.`);
  }

  let totalSen = node.tarifSen;
  let totalMenit = node.menit;
  let jumlahItem = 1;

  for (const anak of node.anak ?? []) {
    const hasilAnak = hitungPaketBertingkat(anak, kedalaman + 1, maksKedalaman);
    totalSen += hasilAnak.totalSen;
    totalMenit += hasilAnak.totalMenit;
    jumlahItem += hasilAnak.jumlahItem;
  }

  return { totalSen, totalMenit, jumlahItem };
}

if (import.meta.main) {
  try {
    const maks = Number(process.argv[2] ?? "5");
    if (!Number.isInteger(maks) || maks < 0) {
      throw new TypeError("Argumen batas kedalaman harus bilangan bulat >= 0.");
    }

    const paketStudio: ItemPaketBertingkat = {
      nama: "Paket Wedding & Prewed",
      tarifSen: 30_000_000,
      menit: 30,
      anak: [
        { nama: "Make Up Artis", tarifSen: 45_000_000, menit: 90 },
        {
          nama: "Sesi Outdoor",
          tarifSen: 50_000_000,
          menit: 120,
          anak: [{ nama: "Cetak Kanvas A2", tarifSen: 15_000_000, menit: 0 }],
        },
      ],
    };

    const ringkas = hitungPaketBertingkat(paketStudio, 0, maks);
    const totalRp = Math.trunc(ringkas.totalSen / 100).toLocaleString("id-ID");
    console.log(
      `=== Paket Studio · ${paketStudio.nama} ===\nItem  : ${ringkas.jumlahItem}\nDurasi: ${ringkas.totalMenit} menit\nTotal : Rp ${totalRp}`,
    );
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = err instanceof RangeError && /melampaui batas/i.test(err.message) ? 2 : 1;
  }
}
