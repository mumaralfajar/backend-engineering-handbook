// File: test/tipe-dan-operator.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  formatRupiahDariSen,
  hitungTagihanSen,
  jumlahkanOmzetSen,
  parseBilanganBulatPositif,
  tentukanDiskonPersen,
  type LayananSalon,
} from "../src/tipe-dan-operator.ts";

describe("Modul 02 · Tipe data & operator TypeScript", () => {
  const layananPromo: LayananSalon = {
    kode: "SLN-CREAM",
    nama: "Creambath Aromaterapi",
    tarifSen: 15_000_000, // Rp 150.000
    metadata: { promoDiskonPersen: 15 },
  };

  it("mempertahankan diskon 0% dengan operator ?? alih-alih ||", () => {
    const diskon = tentukanDiskonPersen(layananPromo, 0);
    assert.equal(diskon, 0);

    const hasil = hitungTagihanSen(layananPromo, 0, "2026-12-10T03:00:00Z");
    assert.equal(hasil.totalBayarSen, 15_000_000);
    assert.equal(hasil.catatan, "Tidak ada catatan khusus");
    assert.match(hasil.jadwalWib, /10[.,]00 WIB/);
  });

  it("mem-parse unknown valid dan menolak nilai negatif atau teks", () => {
    assert.equal(parseBilanganBulatPositif(" 250000 ", "Tarif"), 250000);
    assert.throws(() => parseBilanganBulatPositif(-10, "Tarif"), RangeError);
    assert.throws(() => parseBilanganBulatPositif(null, "Tarif"), TypeError);
  });

  it("menghitung akumulasi omzet sen memakai bigint tanpa batas float", () => {
    const total = jumlahkanOmzetSen([15_000_000, 20_000_000]);
    assert.equal(total, 35_000_000n);
    assert.match(formatRupiahDariSen(total), /350\.000/);
  });
});
