// File: src/cli-paket.ts
import {
  buatAkunSalon,
  buatPenghitungTenant,
  formatLabelDurasi,
  formatRupiahSen,
  hitungPaketRekursif,
  hitungTotalBookingSen,
  jumlahkanTarifSen,
  type SimpulPaket,
} from "./fungsi-booking.ts";

function main(): void {
  console.log("=== Demo Method & Function · salon-melati-rekaan & studio-senja-rekaan ===");

  const sumRest = jumlahkanTarifSen(15_000_000, 7_500_000, 2_500_000);
  const tagihan = hitungTotalBookingSen(sumRest, 10, "Jadwal pagi prioritas");
  console.log(`Rest + Default -> ${formatRupiahSen(tagihan.totalSen)} (${tagihan.ringkasanCatatan})`);

  console.log(`Overload (95 mnt -> string): ${formatLabelDurasi(95)} | ("95m" -> number): ${formatLabelDurasi("95m")}`);

  const hitungMelati = buatPenghitungTenant("MLT", 500_000);
  const transaksi1 = hitungMelati(12_000_000);
  const transaksi2 = hitungMelati(15_000_000);
  console.log(`Closure -> ${transaksi1.label}=${formatRupiahSen(transaksi1.totalSen)}, ${transaksi2.label}=${formatRupiahSen(transaksi2.totalSen)}`);

  const akun = buatAkunSalon("studio-senja-rekaan");
  const lepasArrow = akun.ambilTagArrow;
  console.log(`Method terikat -> ${akun.ambilTagBiasa()} | Detached arrow -> ${lepasArrow()}`);

  const paketBridal: SimpulPaket = {
    nama: "Paket Bridal Lengkap",
    tarifDasarSen: 50_000_000,
    durasiMenit: 30,
    subPaket: [
      { nama: "Tata Rias", tarifDasarSen: 85_000_000, durasiMenit: 90 },
      {
        nama: "Sesi Studio Foto",
        tarifDasarSen: 40_000_000,
        durasiMenit: 60,
        subPaket: [{ nama: "Editing 20 Foto", tarifDasarSen: 25_000_000, durasiMenit: 30 }],
      },
    ],
  };
  const hasilPaket = hitungPaketRekursif(paketBridal);
  console.log(`Rekursi Paket -> Total ${formatRupiahSen(hasilPaket.totalSen)} (${hasilPaket.totalMenit} menit)`);
}

main();
