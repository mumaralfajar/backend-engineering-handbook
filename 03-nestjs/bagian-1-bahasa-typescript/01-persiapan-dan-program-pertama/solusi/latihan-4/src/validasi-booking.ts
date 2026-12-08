// File: solusi/latihan-4/src/validasi-booking.ts
// Validasi slot booking dengan exit code deterministik (0=lolos, 2=gagal aturan DP/slot, 1=argumen salah).

import { pathToFileURL } from "node:url";

export interface HasilValidasi {
  readonly exitCode: 0 | 1 | 2;
  readonly pesan: string;
}

const slotTerisi = new Set<string>(["salon-melati-rekaan|2026-12-08T07:00:00Z"]);
const DP_MINIMUM_SEN = 5_000_000; // Rp 50.000

export function validasiBookingBaru(
  tenantSlug: string,
  mulaiUtcIso: string,
  dpSen: number
): HasilValidasi {
  if (!tenantSlug.trim() || !mulaiUtcIso.endsWith("Z") || Number.isNaN(Date.parse(mulaiUtcIso))) {
    return { exitCode: 1, pesan: "Input tidak valid: wajib tenantSlug dan timestamp UTC ISO berakhiran Z." };
  }
  if (!Number.isInteger(dpSen) || dpSen < 0) {
    return { exitCode: 1, pesan: "Input tidak valid: DP harus bilangan bulat sen >= 0." };
  }
  if (dpSen < DP_MINIMUM_SEN) {
    return { exitCode: 2, pesan: "DITOLAK_DP: DP minimal adalah Rp 50.000." };
  }
  if (slotTerisi.has(`${tenantSlug}|${mulaiUtcIso}`)) {
    return { exitCode: 2, pesan: "BENTROK_JADWAL: slot pada jam tersebut sudah terisi." };
  }
  return { exitCode: 0, pesan: `DITERIMA: slot ${mulaiUtcIso} siap dipesan.` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tenant = "", iso = "", dpRupiahArg = ""] = process.argv.slice(2);
  const dpRupiah = Number(dpRupiahArg);
  if (!tenant || !iso || !Number.isInteger(dpRupiah)) {
    console.error("Pemakaian: node src/validasi-booking.ts <tenantSlug> <utcIso> <dpRupiah>");
    process.exitCode = 1;
  } else {
    const res = validasiBookingBaru(tenant, iso, dpRupiah * 100);
    if (res.exitCode === 0) {
      console.log(res.pesan);
    } else {
      console.error(res.pesan);
    }
    process.exitCode = res.exitCode;
  }
}
