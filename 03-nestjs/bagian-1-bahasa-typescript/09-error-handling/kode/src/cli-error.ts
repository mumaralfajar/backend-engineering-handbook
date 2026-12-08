// File: src/cli-error.ts
import {
  BookingDomainError,
  buatKoneksiAsync,
  buatKunciBookingSync,
  ekstrakPesanError,
  pesanSlotLayanan,
  prosesBatchWebhook,
} from './penanganan-error.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Error Handling TS ===');

// 1. Custom Error + cause chaining + catch (unknown) narrowing
try {
  try {
    throw new TypeError('Koneksi ke gateway pembayaran putus');
  } catch (penyebab) {
    throw new BookingDomainError('PEMBAYARAN_TERTUNDA', 'Verifikasi pembayaran gagal', penyebab);
  }
} catch (err: unknown) {
  console.log(`Cause chaining=${ekstrakPesanError(err)}`);
}

// 2. Promise.allSettled bebas unhandled rejection
const batch = await prosesBatchWebhook(['MLT-01', 'ERR-02', 'SNJ-03']);
console.log(`Batch Promise.allSettled: sukses=${batch.sukses}, gagal=${batch.gagal}`);

// 3. Explicit Resource Management: using (sync) & await using (async) walau dilempar error!
const jejakSync: string[] = [];
try {
  using kunci = buatKunciBookingSync('SLOT-14', jejakSync);
  kunci.catat('TANDAI_TERISI');
  throw new Error('Simulasi gangguan tengah transaksi');
} catch {
  jejakSync.push('CAUGHT');
}
console.log(`Using sync walau error=${jejakSync.join(' -> ')}`);

const jejakAsync: string[] = [];
{
  await using conn = buatKoneksiAsync('WA-NOTIF', jejakAsync);
  await conn.kirimAsync('KONFIRMASI_MLT');
}
console.log(`Await using async=${jejakAsync.join(' -> ')}`);

// 4. Discriminated Union Result pattern
const rOk = pesanSlotLayanan(4, 60);
const rFail = pesanSlotLayanan(0, 60);
console.log(
  `Result OK=${rOk.ok ? rOk.nilai.sisaBaru : rOk.error.kode} | Gagal=${rFail.ok ? rFail.nilai.sisaBaru : rFail.error.kode}`,
);
