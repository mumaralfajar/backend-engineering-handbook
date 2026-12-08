import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pilihSlotTerbatas, type PermintaanSlot } from "../src/filter-slot.ts";

describe("Latihan 2 · for...of, continue, break, & truthy/falsy", () => {
  it("melewati item dibatalkan dan berhenti saat batas menit penuh", () => {
    const daftar: PermintaanSlot[] = [
      { kode: "A1", durasiMenit: 60, status: "TERSEDIA", tambahanMenit: 0 },
      { kode: "A2", durasiMenit: 45, status: "DIBATALKAN" },
      { kode: "A3", durasiMenit: 90, status: "TERSEDIA" },
      { kode: "A4", durasiMenit: 60, status: "TERSEDIA" },
    ];
    assert.deepEqual(pilihSlotTerbatas(daftar, 160), {
      terpilih: ["A1", "A3"],
      terpakaiMenit: 150,
    });
  });
});
