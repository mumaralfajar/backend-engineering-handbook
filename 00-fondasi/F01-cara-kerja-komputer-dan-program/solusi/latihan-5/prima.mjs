// File: solusi/latihan-5/prima.mjs
const UKURAN_BLOK = 1000;

function adalahPrima(n) {
  if (n < 2) return false;
  for (let pembagi = 2; pembagi * pembagi <= n; pembagi++) {
    if (n % pembagi === 0) return false;
  }
  return true;
}

// Rentang 0..batas dipotong per blok, lalu blok dibagikan bergiliran ke worker.
export function hitungBagian(indeks, jumlahWorker, batas) {
  let jumlah = 0;
  for (let awal = indeks * UKURAN_BLOK; awal <= batas; awal += jumlahWorker * UKURAN_BLOK) {
    const akhir = Math.min(awal + UKURAN_BLOK - 1, batas);
    for (let n = awal; n <= akhir; n++) {
      if (adalahPrima(n)) jumlah++;
    }
  }
  return jumlah;
}
