// File: test/aturan-booking.test.ts
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  daftarLabelMetadata,
  hitungBiayaAdminSen,
  hitungRetryKonfirmasi,
  susunJadwalShift,
  validasiBookingMasuk,
  type SlotAntrean,
} from "../src/aturan-booking.ts";

describe("Modul 03 · Control flow TypeScript", () => {
  it("guard clause menerima DP 0 (bukan dianggap falsy)", () => {
    assert.deepEqual(validasiBookingMasuk("salon-melati-rekaan", 60, 0), {
      disetujui: true,
      alasan: "DISETUJUI",
    });
    assert.equal(validasiBookingMasuk("", 60, 0).disetujui, false);
    assert.equal(validasiBookingMasuk("salon-melati-rekaan", 0, 0).disetujui, false);
  });

  it("switch exhaustive menghitung admin QRIS, VA (ternary), dan TUNAI", () => {
    assert.equal(hitungBiayaAdminSen("QRIS", 10_000_000), 70_000);
    assert.equal(hitungBiayaAdminSen("VIRTUAL_ACCOUNT", 15_000_000), 400_000);
    assert.equal(hitungBiayaAdminSen("VIRTUAL_ACCOUNT", 25_000_000), 0);
    assert.equal(hitungBiayaAdminSen("TUNAI", 10_000_000), 0);
  });

  it("for...of + continue + break menyusun jadwal shift hingga batas kapasitas", () => {
    const antrean: SlotAntrean[] = [
      { idSlot: "S1", layanan: "A", durasiMenit: 60, tarifSen: 100_000, dibatalkan: false },
      { idSlot: "S2", layanan: "B", durasiMenit: 45, tarifSen: 100_000, dibatalkan: true },
      { idSlot: "S3", layanan: "C", durasiMenit: 90, tarifSen: 100_000, dibatalkan: false },
      { idSlot: "S4", layanan: "D", durasiMenit: 60, tarifSen: 100_000, dibatalkan: false },
    ];
    const hasil = susunJadwalShift(antrean, 180);
    assert.equal(hasil.terpilih.length, 2);
    assert.deepEqual(hasil.dilewati, ["S2"]);
    assert.equal(hasil.terhentiDi, "S4");
    assert.equal(hasil.totalMenit, 150);
  });

  it("do-while retry & for...in metadata berfungsi sesuai kontrak", () => {
    assert.equal(hitungRetryKonfirmasi(2), 2);
    assert.equal(hitungRetryKonfirmasi(99), 3);
    assert.deepEqual(daftarLabelMetadata({ a: "1", b: "2" }), ["a=1", "b=2"]);
  });
});
