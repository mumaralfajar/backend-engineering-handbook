// File: solusi/latihan-1/kartu-slot.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import { formatKartuSlot } from "./kartu-slot.ts";

test("formatKartuSlot menampilkan status TERSEDIA untuk slot aktif", () => {
  const out = formatKartuSlot({
    kodeSlot: "SLT-009",
    namaLayanan: "Cukur & Cuci",
    hargaSen: 7_500_000,
    tersedia: true,
  });
  assert.equal(out, "SLT-009 | Cukur & Cuci | Rp 75.000 [TERSEDIA]");
});
