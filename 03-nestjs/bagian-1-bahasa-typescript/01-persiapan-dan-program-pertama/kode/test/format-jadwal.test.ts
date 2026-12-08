// File: test/format-jadwal.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import { formatSlotWib, formatTarifRupiah } from "../src/format-jadwal.ts";

test("formatTarifRupiah mengonversi sen integer menjadi format Rupiah tanpa float", () => {
  assert.equal(formatTarifRupiah(15_000_000), "Rp 150.000");
});

test("formatSlotWib menampilkan tenant, layanan, dan waktu WIB dari input UTC", () => {
  const hasil = formatSlotWib({
    tenantSlug: "klinik-anggrek-rekaan",
    namaLayanan: "Facial Dasar",
    mulaiUtcIso: "2026-12-08T07:30:00Z",
    tarifSen: 20_000_000,
  });
  assert.match(hasil, /\[klinik-anggrek-rekaan\]/);
  assert.match(hasil, /Facial Dasar/);
  assert.match(hasil, /14\.30 WIB|14:30 WIB/);
});

test("formatSlotWib melempar RangeError jika timestamp tidak valid", () => {
  assert.throws(
    () =>
      formatSlotWib({
        tenantSlug: "demo",
        namaLayanan: "Tes",
        mulaiUtcIso: "bukan-tanggal",
        tarifSen: 100,
      }),
    RangeError
  );
});
