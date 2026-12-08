// File: solusi/latihan-2/test/hitung-diskon.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import { hitungDiskonBooking } from "../src/hitung-diskon.ts";

test("hitungDiskonBooking menghitung diskon persentase secara eksak pada minor unit sen", () => {
  const res = hitungDiskonBooking(15_000_000, 15);
  assert.equal(res.potonganSen, 2_250_000);
  assert.equal(res.tarifAkhirSen, 12_750_000);
});

test("hitungDiskonBooking menolak persentase > 100", () => {
  assert.throws(() => hitungDiskonBooking(10_000_000, 120), RangeError);
});
