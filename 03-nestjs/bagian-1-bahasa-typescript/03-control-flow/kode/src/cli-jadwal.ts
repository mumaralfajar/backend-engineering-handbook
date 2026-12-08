// File: src/cli-jadwal.ts
// Program CLI untuk studio-senja-rekaan yang memproses antrean slot,
// menghitung biaya admin metode bayar, dan menampilkan ringkasan shift.

import {
  daftarLabelMetadata,
  hitungBiayaAdminSen,
  hitungRetryKonfirmasi,
  susunJadwalShift,
  validasiBookingMasuk,
  type MetodeBayar,
  type SlotAntrean,
} from "./aturan-booking.ts";

function main(): void {
  const metodeInput = (process.argv[2] ?? "QRIS").trim().toUpperCase();
  let metode: MetodeBayar;
  switch (metodeInput) {
    case "QRIS":
    case "VIRTUAL_ACCOUNT":
    case "TUNAI":
      metode = metodeInput;
      break;
    default:
      throw new TypeError(`Metode bayar tidak dikenal: ${metodeInput}`);
  }

  const cek = validasiBookingMasuk("studio-senja-rekaan", 90, 0); // DP 0 harus sah!
  if (!cek.disetujui) {
    throw new RangeError(cek.alasan);
  }

  const antrean: SlotAntrean[] = [
    { idSlot: "SLT-01", layanan: "Foto Katalog 1 Jam", durasiMenit: 60, tarifSen: 25_000_000, dibatalkan: false },
    { idSlot: "SLT-02", layanan: "Video Reels Produk", durasiMenit: 45, tarifSen: 18_000_000, dibatalkan: true },
    { idSlot: "SLT-03", layanan: "Potret Tim 90 Menit", durasiMenit: 90, tarifSen: 35_000_000, dibatalkan: false },
    { idSlot: "SLT-04", layanan: "Sewa Lighting Full", durasiMenit: 120, tarifSen: 50_000_000, dibatalkan: false },
  ];

  const rencana = susunJadwalShift(antrean, 180);
  const labelShift = rencana.totalMenit >= 150 ? "SHIFT_PADAT" : "SHIFT_LONGGAR";
  const retry = hitungRetryKonfirmasi(2);
  const catatanMeta = daftarLabelMetadata({ tenant: "studio-senja-rekaan", kota: "Jakarta" });

  console.log(`=== Rencana Shift Studio · ${catatanMeta.join(" | ")} ===`);
  for (let i = 0; i < rencana.terpilih.length; i++) {
    const s = rencana.terpilih[i];
    const admin = hitungBiayaAdminSen(metode, s.tarifSen);
    const totalRp = Math.trunc((s.tarifSen + admin) / 100).toLocaleString("id-ID");
    console.log(`${i + 1}. [TERIMA] ${s.idSlot} (${s.durasiMenit} mnt) -> Rp ${totalRp}`);
  }
  console.log(`Dilewati (continue): ${rencana.dilewati.join(", ") || "-"}`);
  console.log(`Terhenti (break)   : ${rencana.terhentiDi ?? "-"}`);
  console.log(`Total Terpakai     : ${rencana.totalMenit} menit (${labelShift}) | Retry notif: ${retry}x`);
}

try {
  main();
} catch (err) {
  console.error(`Error: ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
}
