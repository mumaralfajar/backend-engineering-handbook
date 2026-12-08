import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { konversiRupiahSen } from "../src/overload-format.ts";

describe("Latihan 2 · Function overload signature", () => {
  it("mengembalikan string saat input number dan number sen saat input string", () => {
    const teks: string = konversiRupiahSen(15_000_000);
    const sen: number = konversiRupiahSen("Rp 150.000");
    assert.equal(teks, "Rp 150.000");
    assert.equal(sen, 15_000_000);
  });

  it("melempar error pada input teks kosong atau angka negatif", () => {
    assert.throws(() => konversiRupiahSen(-100), RangeError);
    assert.throws(() => konversiRupiahSen("Gratis"), TypeError);
  });
});
