// File: solusi/latihan-3/src/rekap-jadwal.ts

import { pathToFileURL } from "node:url";
import type { JadwalBooking } from "./slot.ts";

export function formatJadwalTenant(
  daftar: readonly JadwalBooking[],
  tenantSlug?: string
): string[] {
  const tersaring = tenantSlug
    ? daftar.filter((j) => j.tenantSlug === tenantSlug)
    : daftar;

  return tersaring.map((j) => {
    const waktuWib = new Date(j.mulaiUtcIso).toLocaleString("id-ID", {
      timeZone: "Asia/Jakarta",
      hour: "2-digit",
      minute: "2-digit",
    });
    return `${j.id} | ${j.tenantSlug} | ${j.layanan} (${waktuWib} WIB) [${j.status}]`;
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const contoh: JadwalBooking[] = [
    {
      id: "BK-101",
      tenantSlug: "salon-melati-rekaan",
      layanan: "Creambath",
      mulaiUtcIso: "2026-12-08T04:00:00Z",
      status: "TERKONFIRMASI",
    },
    {
      id: "BK-102",
      tenantSlug: "studio-senja-rekaan",
      layanan: "Sewa Studio 2 Jam",
      mulaiUtcIso: "2026-12-08T08:00:00Z",
      status: "MENUNGGU_DP",
    },
  ];
  for (const baris of formatJadwalTenant(contoh, process.argv[2])) {
    console.log(baris);
  }
}
