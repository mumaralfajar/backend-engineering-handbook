import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hitungBiayaPaketSen } from "./hitung-paket.ts";

describe("Latihan 1 · Default, optional & rest parameter", () => {
  it("menghitung rest parameter dan default parameter dengan tepat", () => {
    assert.deepEqual(hitungBiayaPaketSen(20_000_000), {
      totalSen: 20_000_000,
      keterangan: "Standar",
    });
    assert.deepEqual(hitungBiayaPaketSen(20_000_000, 10, "Bonus", 5_000_000, 2_000_000), {
      totalSen: 24_300_000,
      keterangan: "Bonus",
    });
  });
});
