import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { formatStrukTeks, hitungStrukKasir } from "../src/kasir-booking.ts";

describe("Latihan 4 · Kasir booking studio-senja-rekaan", () => {
  it("menghitung DPP, PPN 11%, dan mempertahankan diskon 0%", () => {
    const struk = hitungStrukKasir({
      pelanggan: "Nadia Putri",
      paket: "Foto Katalog Produk 2 Jam",
      tarifRupiahRaw: "500000",
      diskonPersenRaw: "0",
      waktuUtcIso: "2026-12-10T05:00:00Z",
    });
    assert.equal(struk.subtotalSen, 50_000_000);
    assert.equal(struk.ppnSen, 5_500_000);
    assert.equal(struk.totalAkhirSen, 55_500_000);
    assert.match(struk.jadwalWib, /12[.,]00 WIB/);
    assert.match(formatStrukTeks(struk), /Rp 555\.000/);
  });

  it("menolak diskon > 50% atau tarif non-integer", () => {
    assert.throws(
      () =>
        hitungStrukKasir({
          pelanggan: "Nadia",
          paket: "Foto",
          tarifRupiahRaw: 500000,
          diskonPersenRaw: 75,
          waktuUtcIso: "2026-12-10T05:00:00Z",
        }),
      RangeError,
    );
    assert.throws(
      () =>
        hitungStrukKasir({
          pelanggan: "Nadia",
          paket: "Foto",
          tarifRupiahRaw: "abc",
          diskonPersenRaw: 0,
          waktuUtcIso: "2026-12-10T05:00:00Z",
        }),
      RangeError,
    );
  });
});
