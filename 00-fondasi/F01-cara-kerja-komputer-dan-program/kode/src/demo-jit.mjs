// File: kode/src/demo-jit.mjs
import { hitungPrima } from './prima.mjs';

const mulai = performance.now();
const jumlah = hitungPrima(3_000_000);
console.log(`${jumlah} bilangan prima dalam ${Math.round(performance.now() - mulai)} ms`);
