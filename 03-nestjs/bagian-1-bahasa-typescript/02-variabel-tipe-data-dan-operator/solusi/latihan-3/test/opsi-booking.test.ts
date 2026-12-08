import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { terapkanDefaultBooking } from "../src/opsi-booking.ts";

describe("Latihan 3 · Optional chaining & nullish coalescing", () => {
  it("mempertahankan angka 0 eksplisit saat memakai ??", () => {
    const hasil = terapkanDefaultBooking({
      tenantSlug: "studio-senja-rekaan",
      opsi: { dpPersen: 0, biayaLayananSen: 0, labelCabang: null },
    });
    assert.equal(hasil.dpPersen, 0);
    assert.equal(hasil.biayaLayananSen, 0);
    assert.equal(hasil.labelCabang, "Studio Utama");
  });

  it("memakai nilai fallback saat properti opsi tidak dikirim", () => {
    const hasil = terapkanDefaultBooking({ tenantSlug: "salon-melati-rekaan" });
    assert.equal(hasil.dpPersen, 30);
    assert.equal(hasil.biayaLayananSen, 500_000);
    assert.equal(hasil.labelCabang, "Studio Utama");
  });
});
