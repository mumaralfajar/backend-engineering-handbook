export type KanalPembayaran = "QRIS" | "TRANSFER_BANK" | "KARTU_KREDIT";

function assertKanalMustahil(kanal: never): never {
  throw new TypeError(`Kanal tidak dikenal: ${String(kanal)}`);
}

export function hitungBiayaLayananSen(kanal: KanalPembayaran, nilaiSen: number): number {
  if (!Number.isSafeInteger(nilaiSen) || nilaiSen <= 0) {
    throw new RangeError("Nilai transaksi harus bilangan bulat positif.");
  }

  switch (kanal) {
    case "QRIS":
      return Math.trunc((nilaiSen * 7) / 1000);
    case "TRANSFER_BANK":
      return nilaiSen >= 50_000_000 ? 0 : 450_000;
    case "KARTU_KREDIT":
      return Math.trunc((nilaiSen * 25) / 1000) + 200_000;
    default:
      return assertKanalMustahil(kanal);
  }
}

if (import.meta.main) {
  const kanal = (process.argv[2] ?? "TRANSFER_BANK") as KanalPembayaran;
  const biaya = hitungBiayaLayananSen(kanal, 25_000_000);
  console.log(`Kanal=${kanal} -> Biaya admin Rp ${Math.trunc(biaya / 100).toLocaleString("id-ID")}`);
}
