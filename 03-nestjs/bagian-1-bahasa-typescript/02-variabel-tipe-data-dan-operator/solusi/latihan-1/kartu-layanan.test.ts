import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatKartuLayanan } from "./kartu-layanan.ts";

describe("Latihan 1 · Kartu layanan", () => {
  it("memformat tarif sen ke Rupiah dalam template literal", () => {
    const out = formatKartuLayanan({
      kode: "SLN-02",
      nama: "Potong Rambut",
      durasiMenit: 45,
      tarifSen: 9_500_000,
      aktif: true,
    });
    assert.match(out, /^\[AKTIF\] SLN-02 - Potong Rambut \(45 menit\) · Rp 95\.000$/);
  });
});
