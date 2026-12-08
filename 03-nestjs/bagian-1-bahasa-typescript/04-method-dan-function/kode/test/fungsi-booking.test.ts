// File: test/fungsi-booking.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buatAkunSalon,
  buatPenghitungTenant,
  formatLabelDurasi,
  hitungPaketRekursif,
  hitungTotalBookingSen,
  jumlahkanTarifSen,
} from "../src/fungsi-booking.ts";

describe("Modul 04 · Function, overload, closure, this & rekursi", () => {
  it("mendukung rest parameter, default, dan optional parameter", () => {
    const sum = jumlahkanTarifSen(10_000_000, 5_000_000);
    assert.equal(sum, 15_000_000);
    assert.deepEqual(hitungTotalBookingSen(sum), {
      totalSen: 15_000_000,
      ringkasanCatatan: "Tanpa catatan",
    });
  });

  it("function overload mengetik hasil string atau number sesuai argumen", () => {
    const teks: string = formatLabelDurasi(135);
    const menit: number = formatLabelDurasi("135 menit");
    assert.equal(teks, "2j 15m");
    assert.equal(menit, 135);
  });

  it("closure menjaga nomorUrut terisolasi per instance pabrik fungsi", () => {
    const hitA = buatPenghitungTenant("A", 500_000);
    const hitB = buatPenghitungTenant("B", 200_000);
    assert.deepEqual(hitA(1_000_000), { label: "A#1", totalSen: 1_500_000 });
    assert.deepEqual(hitA(2_000_000), { label: "A#2", totalSen: 2_500_000 });
    assert.deepEqual(hitB(1_000_000), { label: "B#1", totalSen: 1_200_000 });
  });

  it("function biasa kehilangan 'this' saat dilepas sedangkan arrow tetap leksikal", () => {
    const akun = buatAkunSalon("salon-melati-rekaan");
    const lepasArrow = akun.ambilTagArrow;
    assert.equal(lepasArrow(), "ArrowTenant:salon-melati-rekaan");

    // Melepas method biasa (tanpa bind) memicu TypeError di strict mode saat membaca this.namaTenant
    const lepasBiasa = akun.ambilTagBiasa as unknown as () => string;
    assert.throws(() => lepasBiasa(), TypeError);
  });

  it("rekursi paket bertingkat menghitung total dan memblokir maxDepth", () => {
    const tree = {
      nama: "Utama",
      tarifDasarSen: 10_000_000,
      durasiMenit: 30,
      subPaket: [{ nama: "Sub", tarifDasarSen: 5_000_000, durasiMenit: 15 }],
    };
    assert.deepEqual(hitungPaketRekursif(tree), { totalSen: 15_000_000, totalMenit: 45 });
    assert.throws(() => hitungPaketRekursif(tree, 0, 0), RangeError);
  });
});
