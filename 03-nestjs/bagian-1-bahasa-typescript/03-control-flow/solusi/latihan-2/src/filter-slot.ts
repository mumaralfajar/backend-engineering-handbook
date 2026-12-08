export interface PermintaanSlot {
  readonly kode: string;
  readonly durasiMenit: number;
  readonly status: "TERSEDIA" | "DIBATALKAN";
  readonly tambahanMenit?: number;
}

export function pilihSlotTerbatas(
  daftar: readonly PermintaanSlot[],
  maksMenit: number,
): { terpilih: string[]; terpakaiMenit: number } {
  const terpilih: string[] = [];
  let terpakaiMenit = 0;

  // for...of mengiterasi elemen array secara langsung tanpa risiko indeks string milik for...in
  for (const item of daftar) {
    if (item.status === "DIBATALKAN") {
      continue;
    }

    // Cek undefined secara eksplisit karena tambahanMenit: 0 sah dan tidak boleh dianggap falsy
    const extra = item.tambahanMenit !== undefined ? item.tambahanMenit : 0;
    const totalItemMenit = item.durasiMenit + extra;

    if (terpakaiMenit + totalItemMenit > maksMenit) {
      break;
    }

    terpakaiMenit += totalItemMenit;
    terpilih.push(item.kode);
  }

  return { terpilih, terpakaiMenit };
}
