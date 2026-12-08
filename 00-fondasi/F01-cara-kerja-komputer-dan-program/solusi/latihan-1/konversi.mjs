// File: solusi/latihan-1/konversi.mjs
const DIGIT = '0123456789ABCDEF';

// Desimal -> basis lain: bagi berulang, sisa bagi menjadi digit dari kanan.
export function dariDesimal(nilai, basis) {
  if (!Number.isInteger(nilai) || nilai < 0) throw new RangeError('nilai harus bilangan bulat >= 0');
  let sisa = nilai;
  let hasil = '';
  do {
    hasil = DIGIT[sisa % basis] + hasil;
    sisa = Math.floor(sisa / basis);
  } while (sisa > 0);
  return hasil;
}

// Basis lain -> desimal: geser nilai lama satu posisi, lalu tambahkan digit baru.
export function keDesimal(teks, basis) {
  if (teks.length === 0) throw new RangeError('teks kosong');
  let nilai = 0;
  for (const karakter of teks.toUpperCase()) {
    const digit = DIGIT.indexOf(karakter);
    if (digit < 0 || digit >= basis) throw new RangeError(`digit tidak sah: ${karakter}`);
    nilai = nilai * basis + digit;
  }
  return nilai;
}
