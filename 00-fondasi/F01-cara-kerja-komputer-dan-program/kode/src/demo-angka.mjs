// File: kode/src/demo-angka.mjs
import { toBinary, toHex } from './angka.mjs';

console.log('desimal  biner     heks');
for (const nilai of [0, 1, 10, 65, 200, 255]) {
  console.log(`${String(nilai).padStart(7)}  ${toBinary(nilai)}  ${toHex(nilai)}`);
}

// Literal biner (0b) dan heksadesimal (0x) hanyalah cara lain menulis angka yang sama.
console.log('0b11001000 === 200 :', 0b11001000 === 200);
console.log('0xC8 === 200       :', 0xc8 === 200);

// Satu byte hanya muat 0-255. Uint8Array membuang bit di luar 8 bit.
const satuByte = new Uint8Array([255]);
satuByte[0] += 1;
console.log('255 + 1 dalam 1 byte =', satuByte[0]);

// Pecahan desimal tidak selalu bisa disimpan persis dalam biner.
console.log('0.1 + 0.2 =', 0.1 + 0.2);
// Untuk uang: simpan dalam satuan terkecil sebagai bilangan bulat.
const hargaSen = 10n + 20n;
console.log('10 sen + 20 sen =', `${hargaSen} sen`);
