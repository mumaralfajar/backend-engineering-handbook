export type PaketStudio = "FOTO_PRODUK" | "REELS_VIDEO" | "SEWA_RUANGAN";

function assertPaketMustahil(paket: never): never {
  throw new TypeError(`Paket studio tidak dikenal: ${String(paket)}`);
}

export function tarifPerJamSen(paket: PaketStudio): number {
  switch (paket) {
    case "FOTO_PRODUK":
      return 25_000_000;
    case "REELS_VIDEO":
      return 35_000_000;
    case "SEWA_RUANGAN":
      return 15_000_000;
    default:
      return assertPaketMustahil(paket);
  }
}

export interface RencanaSesi {
  readonly paket: PaketStudio;
  readonly sesiDipakai: number;
  readonly durasiTotalJam: number;
  readonly totalBiayaSen: number;
}

export function rencanakanSesiStudio(
  paket: PaketStudio,
  kebutuhanJam: number,
  maksJamPerSesi: number,
): RencanaSesi {
  if (!Number.isSafeInteger(kebutuhanJam) || kebutuhanJam <= 0 || kebutuhanJam > 24) {
    throw new RangeError("Kebutuhan jam wajib integer 1..24.");
  }
  if (!Number.isSafeInteger(maksJamPerSesi) || maksJamPerSesi <= 0) {
    throw new RangeError("Kapasitas jam per sesi wajib > 0.");
  }

  let sisaJam = kebutuhanJam;
  let sesiDipakai = 0;
  const maksSesi = 12;
  const hargaJamSen = tarifPerJamSen(paket);
  let totalBiayaSen = 0;

  // Loop while terbatas membagi durasi total ke dalam blok sesi terpisah
  while (sisaJam > 0) {
    sesiDipakai++;
    if (sesiDipakai > maksSesi) {
      throw new RangeError("Jumlah sesi melampaui batas maksimal 12 sesi.");
    }
    const alokasi = sisaJam >= maksJamPerSesi ? maksJamPerSesi : sisaJam;
    totalBiayaSen += alokasi * hargaJamSen;
    sisaJam -= alokasi;
  }

  return {
    paket,
    sesiDipakai,
    durasiTotalJam: kebutuhanJam,
    totalBiayaSen,
  };
}

if (import.meta.main) {
  try {
    const paketArg = (process.argv[2] ?? "FOTO_PRODUK").trim().toUpperCase();
    let paket: PaketStudio;
    switch (paketArg) {
      case "FOTO_PRODUK":
      case "REELS_VIDEO":
      case "SEWA_RUANGAN":
        paket = paketArg;
        break;
      default:
        throw new TypeError(`Paket tidak dikenal: ${paketArg}`);
    }
    const jam = Number(process.argv[3] ?? "5");
    const maks = Number(process.argv[4] ?? "2");
    const hasil = rencanakanSesiStudio(paket, jam, maks);
    const totalRp = Math.trunc(hasil.totalBiayaSen / 100).toLocaleString("id-ID");
    console.log(
      `=== Penjadwal Studio · ${hasil.paket} ===\nSesi  : ${hasil.sesiDipakai} sesi (${hasil.durasiTotalJam} jam)\nTotal : Rp ${totalRp}`,
    );
  } catch (err) {
    console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = err instanceof RangeError && /batas maksimal/i.test(err.message) ? 2 : 1;
  }
}
