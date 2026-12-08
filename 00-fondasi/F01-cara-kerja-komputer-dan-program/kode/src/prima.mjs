// File: kode/src/prima.mjs

// Sengaja memakai cara yang boros agar CPU benar-benar sibuk.
export function hitungPrima(batas) {
  let jumlah = 0;
  for (let n = 2; n <= batas; n++) {
    let prima = true;
    for (let pembagi = 2; pembagi * pembagi <= n; pembagi++) {
      if (n % pembagi === 0) {
        prima = false;
        break;
      }
    }
    if (prima) jumlah++;
  }
  return jumlah;
}
