// File: solusi/latihan-3/test/rekap-jadwal.test.ts

import assert from "node:assert/strict";
import test from "node:test";
import { formatJadwalTenant } from "../src/rekap-jadwal.ts";
import type { JadwalBooking } from "../src/slot.ts";

test("formatJadwalTenant menyaring tenant tertentu dan mengonversi waktu UTC ke WIB", () => {
  const data: JadwalBooking[] = [
    {
      id: "BK-1",
      tenantSlug: "salon-a-rekaan",
      layanan: "Potong Rambut",
      mulaiUtcIso: "2026-12-08T02:00:00Z",
      status: "TERKONFIRMASI",
    },
    {
      id: "BK-2",
      tenantSlug: "salon-b-rekaan",
      layanan: "Manicure",
      mulaiUtcIso: "2026-12-08T05:00:00Z",
      status: "MENUNGGU_DP",
    },
  ];

  const out = formatJadwalTenant(data, "salon-b-rekaan");
  assert.equal(out.length, 1);
  assert.match(out[0], /BK-2 \| salon-b-rekaan \| Manicure \(12[.:]00 WIB\) \[MENUNGGU_DP\]/);
});
