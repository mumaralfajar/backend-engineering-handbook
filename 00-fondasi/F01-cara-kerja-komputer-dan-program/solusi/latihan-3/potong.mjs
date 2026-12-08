// File: solusi/latihan-3/potong.mjs

// Memotong teks agar muat dalam maksByte tanpa membelah code point.
export function potongSesuaiByte(teks, maksByte) {
  let hasil = '';
  let terpakai = 0;
  for (const karakter of teks) {
    // for...of berjalan per code point, bukan per unit UTF-16
    const ukuran = Buffer.byteLength(karakter, 'utf8');
    if (terpakai + ukuran > maksByte) break;
    hasil += karakter;
    terpakai += ukuran;
  }
  return hasil;
}
