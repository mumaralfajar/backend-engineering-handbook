// File: kode/src/demo-race.mjs
import { hitungBersama } from './counter.mjs';

const opsi = { jumlahWorker: 4, pengulangan: 1_000_000 };
console.log('seharusnya   :', opsi.jumlahWorker * opsi.pengulangan);
console.log('tanpa Atomics:', await hitungBersama({ ...opsi, pakaiAtomics: false }));
console.log('pakai Atomics:', await hitungBersama({ ...opsi, pakaiAtomics: true }));
