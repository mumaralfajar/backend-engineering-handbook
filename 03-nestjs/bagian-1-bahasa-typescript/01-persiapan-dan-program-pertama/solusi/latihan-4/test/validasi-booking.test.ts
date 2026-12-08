// File: solusi/latihan-4/test/validasi-booking.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import { validasiBookingBaru } from "../src/validasi-booking.ts";

test("slot baru dengan DP cukup menghasilkan exitCode 0", () => {
  const res = validasiBookingBaru("salon-melati-rekaan", "2026-12-08T09:00:00Z", 5_000_000);
  assert.equal(res.exitCode, 0);
});

test("slot yang sudah terisi menghasilkan BENTROK_JADWAL dan exitCode 2", () => {
  const res = validasiBookingBaru("salon-melati-rekaan", "2026-12-08T07:00:00Z", 5_000_000);
  assert.equal(res.exitCode, 2);
  assert.match(res.pesan, /BENTROK_JADWAL/);
});

test("DP di bawah Rp 50.000 menghasilkan DITOLAK_DP dan exitCode 2", () => {
  const res = validasiBookingBaru("salon-melati-rekaan", "2026-12-08T09:00:00Z", 2_500_000);
  assert.equal(res.exitCode, 2);
  assert.match(res.pesan, /DITOLAK_DP/);
});

test("timestamp tanpa akhiran Z menghasilkan exitCode 1", () => {
  const res = validasiBookingBaru("salon-melati-rekaan", "2026-12-08T09:00:00", 5_000_000);
  assert.equal(res.exitCode, 1);
});
