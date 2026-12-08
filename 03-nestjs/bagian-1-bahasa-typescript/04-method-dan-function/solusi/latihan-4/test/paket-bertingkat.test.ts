import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { hitungPaketBertingkat, type ItemPaketBertingkat } from "../src/paket-bertingkat.ts";

describe("Latihan 4 · Rekursi paket bertingkat & maxDepth guard", () => {
  const sample: ItemPaketBertingkat = {
    nama: "Induk",
    tarifSen: 10_000_000,
    menit: 30,
    anak: [
      {
        nama: "Cabang",
        tarifSen: 5_000_000,
        menit: 15,
        anak: [{ nama: "Daun", tarifSen: 2_500_000, menit: 10 }],
      },
    ],
  };

  it("mengagregasi tarif sen, menit, dan jumlah item secara rekursif", () => {
    assert.deepEqual(hitungPaketBertingkat(sample), {
      totalSen: 17_500_000,
      totalMenit: 55,
      jumlahItem: 3,
    });
  });

  it("melempar RangeError bila kedalaman melampaui maksKedalaman", () => {
    assert.throws(() => hitungPaketBertingkat(sample, 0, 1), RangeError);
  });
});
