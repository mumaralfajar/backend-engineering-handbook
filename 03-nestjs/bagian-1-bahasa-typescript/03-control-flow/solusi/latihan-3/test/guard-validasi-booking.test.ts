import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { periksaPengajuan } from "../src/guard-validasi-booking.ts";

describe("Latihan 3 · Guard clause discriminated union", () => {
  it("menolak di guard lebih awal sesuai prioritas aturan", () => {
    assert.deepEqual(
      periksaPengajuan({
        tenantSlug: "salon-melati-rekaan",
        durasiMenit: 60,
        totalTagihanSen: 50_000_000,
        terverifikasiOtp: false,
      }),
      { diterima: false, alasan: "Transaksi > Rp 300.000 wajib verifikasi OTP." },
    );

    assert.deepEqual(
      periksaPengajuan({
        tenantSlug: "salon-melati-rekaan",
        durasiMenit: 60,
        totalTagihanSen: 0,
        terverifikasiOtp: false,
      }),
      { diterima: true, kode: "OK" },
    );
  });
});
