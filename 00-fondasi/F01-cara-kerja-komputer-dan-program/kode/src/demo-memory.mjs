// File: kode/src/demo-memory.mjs

// 1. Nilai primitif disalin, object dibagikan lewat reference.
let saldoA = 100_000;
let saldoB = saldoA;
saldoB += 50_000;
console.log('primitif :', saldoA, saldoB);

const rekeningA = { pemilik: 'Siti', saldo: 100_000 };
const rekeningB = rekeningA; // bukan salinan
rekeningB.saldo += 50_000;
console.log('object   :', rekeningA.saldo, rekeningB.saldo);

// 2. Stack terbatas: rekursi tanpa henti akan menghabiskannya.
function tanpaHenti() {
  return tanpaHenti();
}
try {
  tanpaHenti();
} catch (error) {
  console.log('stack    :', `${error.name}: ${error.message}`);
}

// 3. Mengukur memory process saat memesan buffer 50 MiB.
const MIB = 1024 * 1024;
const sebelum = process.memoryUsage();
const buffer = Buffer.alloc(50 * MIB, 1);
const sesudah = process.memoryUsage();

console.log('ukuran buffer      :', buffer.length / MIB, 'MiB');
console.log('tambahan arrayBuffers:', Math.round((sesudah.arrayBuffers - sebelum.arrayBuffers) / MIB), 'MiB');
console.log('rss sekarang       :', Math.round(sesudah.rss / MIB), 'MiB');
