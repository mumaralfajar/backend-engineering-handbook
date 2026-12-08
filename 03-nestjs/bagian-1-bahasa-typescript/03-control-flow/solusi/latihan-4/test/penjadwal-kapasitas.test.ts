import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { rencanakanSesiStudio, tarifPerJamSen } from "../src/penjadwal-kapasitas.ts";

describe("Latihan 4 · Penjadwal kapasitas & loop while terbatas", () => {
  it("membagi total jam ke dalam blok sesi dan menghitung tarif sen", () => {
    assert.equal(tarifPerJamSen("REELS_VIDEO"), 35_000_000);
    const rencana = rencanakanSesiStudio("FOTO_PRODUK", 5, 2);
    assert.equal(rencana.sesiDipakai, 3);
    assert.equal(rencana.totalBiayaSen, 125_000_000);
  });

  it("melempar RangeError jika melebihi 12 sesi atau durasi tidak valid", () => {
    assert.throws(() => rencanakanSesiStudio("SEWA_RUANGAN", 15, 1), RangeError);
    assert.throws(() => rencanakanSesiStudio("FOTO_PRODUK", 0, 2), RangeError);
  });
});
