// File: kode/src/demo-teks.mjs
import { rincianUtf8, ukuranByte } from './teks.mjs';

for (const { karakter, codePoint, byte } of rincianUtf8('Aé€😀')) {
  console.log(`${karakter}  ${codePoint.padEnd(7)}  ${byte}`);
}

console.log();
for (const nama of ['Budi', 'René', 'Siti 😀']) {
  console.log(`"${nama}": length=${nama.length}, byte UTF-8=${ukuranByte(nama)}`);
}

// Byte yang sama, dibaca dengan encoding yang salah.
const byteAsli = Buffer.from('René', 'utf8');
console.log();
console.log('dibaca sebagai utf8  :', byteAsli.toString('utf8'));
console.log('dibaca sebagai latin1:', byteAsli.toString('latin1'));
