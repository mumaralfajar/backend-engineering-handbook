import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hitungBiayaLayananSen } from "./hitung-biaya-metode.ts";

describe("Latihan 1 · Exhaustive switch & ternary", () => {
  it("menghitung biaya admin sesuai kanal", () => {
    assert.equal(hitungBiayaLayananSen("QRIS", 10_000_000), 70_000);
    assert.equal(hitungBiayaLayananSen("TRANSFER_BANK", 25_000_000), 450_000);
    assert.equal(hitungBiayaLayananSen("TRANSFER_BANK", 60_000_000), 0);
    assert.equal(hitungBiayaLayananSen("KARTU_KREDIT", 10_000_000), 450_000);
  });
});
