export function hitungBiayaPaketSen(
  tarifDasarSen: number,
  diskonPersen = 0,
  catatan?: string,
  ...biayaTambahanSen: number[]
): { totalSen: number; keterangan: string } {
  let ekstraSen = 0;
  for (const biaya of biayaTambahanSen) {
    ekstraSen += biaya;
  }
  const kotorSen = tarifDasarSen + ekstraSen;
  const potonganSen = Math.trunc((kotorSen * diskonPersen) / 100);
  const ket = catatan?.trim() ? catatan.trim() : "Standar";
  return { totalSen: kotorSen - potonganSen, keterangan: ket };
}

export const formatRingkasSen = (sen: number): string =>
  `Rp ${Math.trunc(sen / 100).toLocaleString("id-ID")}`;

if (import.meta.main) {
  const hasil = hitungBiayaPaketSen(20_000_000, 10, "Include hair tonic", 5_000_000, 2_000_000);
  console.log(`Total Paket (${hasil.keterangan}): ${formatRingkasSen(hasil.totalSen)}`);
}
