import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { parseDurasiKeMenit } from "../src/parser-durasi.ts";

describe("Latihan 2 · Parsing unknown & helper never", () => {
  it("mengonversi MENIT dan JAM dengan validasi unknown", () => {
    assert.equal(parseDurasiKeMenit("90", "MENIT"), 90);
    assert.equal(parseDurasiKeMenit(2, "JAM"), 120);
  });

  it("melempar error pada tipe salah atau angka nol/negatif", () => {
    assert.throws(() => parseDurasiKeMenit(undefined, "MENIT"), TypeError);
    assert.throws(() => parseDurasiKeMenit("0", "JAM"), RangeError);
    assert.throws(() => parseDurasiKeMenit(1.5, "MENIT"), RangeError);
  });
});
