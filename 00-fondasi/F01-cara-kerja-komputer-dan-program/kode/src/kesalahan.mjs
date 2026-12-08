// File: kode/src/kesalahan.mjs
import { StringDecoder } from 'node:string_decoder';

// Salah: tiap potongan diterjemahkan sendiri-sendiri.
export function gabungSalah(potongan) {
  return potongan.map((bagian) => bagian.toString('utf8')).join('');
}

// Benar: decoder menyimpan byte yang belum lengkap sampai potongan berikutnya.
export function gabungBenar(potongan) {
  const decoder = new StringDecoder('utf8');
  return potongan.map((bagian) => decoder.write(bagian)).join('') + decoder.end();
}

// Salah: mengira length sama dengan jumlah byte.
export function muatSalah(teks, maksByte) {
  return teks.length <= maksByte;
}

export function muatBenar(teks, maksByte) {
  return Buffer.byteLength(teks, 'utf8') <= maksByte;
}

// Salah: "salinan" ini masih object yang sama.
export function setorSalah(rekening, jumlah) {
  const baru = rekening;
  baru.saldo += jumlah;
  return baru;
}

// Benar untuk object datar: spread membuat object baru.
export function setorBenar(rekening, jumlah) {
  return { ...rekening, saldo: rekening.saldo + jumlah };
}
