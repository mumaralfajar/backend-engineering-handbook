<!-- status:draft -->

# Modul 13 · Asynchronous & concurrency

> **Track:** NestJS (TypeScript) · **Bagian I:** Bahasa dari nol (TypeScript) · **Level:** Pemula · **Estimasi:** ±6 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menjelaskan cara kerja arsitektur single-threaded JavaScript dan [event loop](../../../05-lampiran/glosarium.md#event-loop) Node.js 26, membedakan prioritas call stack, antrean [microtask](../../../05-lampiran/glosarium.md#microtask) (`Promise.then`, `queueMicrotask`), dan antrean macrotask (`setTimeout`, callback I/O).
2. Mengonversi pola callback klasik (callback hell) menjadi [Promise](../../../05-lampiran/glosarium.md#promise) yang bersih serta merangkai operasi paralel memakai `Promise.all`, `Promise.allSettled`, dan `Promise.race`.
3. Menulis alur non-blocking yang terbaca linier memakai [async/await](../../../05-lampiran/glosarium.md#async-await) lengkap dengan penanganan error yang aman dan bebas unhandled rejection.
4. Membatalkan operasi asinkron serta request jaringan secara kooperatif dan deterministik memakai [AbortController](../../../05-lampiran/glosarium.md#abortcontroller) dan `AbortSignal`.
5. Memindahkan komputasi CPU-bound berat keluar dari event loop utama ke thread terpisah menggunakan [worker threads](../../../05-lampiran/glosarium.md#worker-threads) (`node:worker_threads`) agar layanan NestJS tetap responsif melayani ratusan permintaan I/O bersamaan.

---

## Konsep

Saat backend **salon-melati-rekaan** dan **studio-senja-rekaan** melayani ratusan pemesanan slot secara bersamaan di Node.js 26, seluruh kode JavaScript/TypeScript permintaan HTTP Anda berjalan di atas **satu thread event loop utama** milik V8 dan libuv. Inilah alasan mengapa Node.js sanggup menangani ribuan koneksi jaringan paralel dengan sangat hemat RAM—selama Anda tidak melakukan pekerjaan yang memblokir thread tunggal tersebut!

Jika satu endpoint tidak sengaja melakukan loop perhitungan berat selama 400 milidetik di thread utama atau memakai operasi sinkron seperti `fs.readFileSync`, maka **seluruh pelanggan lain** yang mengantre di server proses itu ikut membeku selama 400 milidetik sebelum respons mereka sempat diproses! Memahami prioritas microtask vs macrotask, orkestrasi `Promise`, pembatalan `AbortController`, konteks request `AsyncLocalStorage`, dan pemisahan kerja CPU via `Worker` menjadi keahlian paling vital bagi setiap backend engineer Node.js dan NestJS.

```
Arsitektur Event Loop & Konkurensi Node.js 26 (TypeScript 7)
   │
   ├──► 1. Event Loop Utama (Single-Threaded V8 + libuv)
   │       ├─► Call Stack (eksekusi kode sinkron saat ini)
   │       ├─► Microtask Queue (queueMicrotask & Promise .then() — selalu dikuras habis lebih dulu!)
   │       └─► Macrotask / Timers Queue (setTimeout, I/O libuv — jalan setelah microtask kosong)
   │
   ├──► 2. Orkestrasi I/O Non-Blocking & Pembatalan
   │       ├─► Promise.all / Promise.allSettled / Promise.race + async/await
   │       └─► AbortController + AbortSignal (signal.throwIfAborted() untuk timeout / klien putus)
   │
   └──► 3. Komputasi CPU-Bound Terisolasi
           └─► node:worker_threads (Worker di thread OS terpisah -> menjaga event loop tetap mulus)
```

### 1. Single-Threaded Event Loop: Call Stack, Microtask, dan Macrotask

Mengapa `Promise.resolve().then(...)` selalu selesai **lebih dulu** daripada `setTimeout(..., 0)` sekalipun timer `setTimeout` didaftarkan beberapa baris lebih awal di dalam fungsi yang sama?

Urutan eksekusi di V8 + Node.js berlangsung persis dalam tiga tahap terurut:
1. **Call stack sinkron**: Semua baris sinkron (`jejak.push('1_SYNC')`) langsung dieksekusi tuntas sampai stack kosong, sembari mendaftarkan callback timer (`setTimeout`) ke macrotask timer queue dan `queueMicrotask` / `Promise.then` ke **[microtask](../../../05-lampiran/glosarium.md#microtask) queue**.
2. **Pengurasan penuh Microtask Queue**: Sesaat setelah call stack sinkron kosong—**sebelum event loop melangkah ke fase timer macrotask apa pun**—V8 menguras **seluruh** antrean microtask hingga benar-benar habis (`2_MICROTASK`, lalu `3_PROMISE`). Hati-hati: jika sebuah microtask menjadwalkan microtask baru dalam loop tak berujung, fase timer dan seluruh request I/O akan kelaparan (microtask starvation)! Pada Node.js Anda mungkin juga menjumpai `process.nextTick()`, yang bahkan dijalankan sebelum antrean microtask Promise standar sehingga sebaiknya dihindari kecuali untuk kebutuhan library internal tertentu; gunakan selalu `queueMicrotask(...)` sesuai standar web/ECMAScript.
3. **Macrotask (Timer & I/O libuv)**: Baru sesudah microtask kosong, event loop memasuki fase timer libuv dan mengeksekusi callback `setTimeout(..., 0)` (`4_MACROTASK`).

### 2. Dari Callback Hell ke Promise, Kombinator (`all`, `allSettled`, `race`), dan Pembatasan Konkurensi

Pada awal sejarah Node.js, I/O asinkron memakai fungsi callback bersarang `(err, res) => { ... }` yang cepat berubah menjadi piramida sulit dibaca (callback hell) ketika ada tiga sampai empat langkah bergantung, plus rentan bug pemanggilan callback dua kali atau error yang lupa diteruskan. Mengubahnya ke [`Promise`](../../../05-lampiran/glosarium.md#promise) lewat pembungkus standar (`new Promise((resolve, reject) => ...)`) atau `node:util` `promisify` memulihkan komposisi bersih dan error propagation terpusat.

Ketika mengeksekusi beberapa Promise secara paralel (jangan melakukan `await` satu per satu di dalam loop jika tugasnya saling independen!), pilih kombinator yang sesuai kontrak kegagalan Anda:

| Kombinator Promise | Kapan Selesai? | Perilaku Saat Ada 1 Promise Reject | Penggunaan Ideal di NestJS |
| :--- | :--- | :--- | :--- |
| **`Promise.all([...])`** | Saat **semua** promise terpenuhi | Langsung reject fail-fast pada error pertama | Mengambil profil tenant dan jadwal staf yang keduanya wajib sukses sebelum render |
| **`Promise.allSettled([...])`** | Saat **semua** selesai (sukses atau gagal) | Tidak pernah reject; mengembalikan status `'fulfilled'` / `'rejected'` tiap item | Mengirim batch webhook atau reminder WhatsApp di mana satu kegagalan tidak boleh membatalkan laporan lainnya |
| **`Promise.race([...])`** | Saat **satu** promise pertama selesai (sukses/gagal) | Jika tercepat reject, hasil ikut reject | Mengatur batas timeout bersaing atau memilih mirror respons tercepat |
| **`Promise.any([...])`** | Saat **satu** promise pertama **berhasil** | Baru melempar `AggregateError` bila seluruh item gagal | Mengambil harga dari beberapa provider cadangan hingga salah satu berhasil |

Kapan membatasi paralelisme? Apabila antrean memiliki 2.000 pengiriman pesan WhatsApp untuk pelanggan **salon-melati-rekaan**, meluncurkan `Promise.allSettled(semua2000.map(...))` seketika akan membuka 2.000 soket TCP serentak dan langsung terkena tolak `429 Too Many Requests` atau kehabisan file descriptor OS! Praktik terbaik di Node.js adalah membagi daftar ke potongan batch berukuran tetap (misalnya 10 atau 20 item per gelombang `for (let i = 0; i < daftar.length; i += 20)`) lalu menjalankan `Promise.allSettled` per gelombang tersebut secara berurutan agar koneksi selalu terukur dan terkendali.

### 3. `async/await` dan Konteks Asinkron (`AsyncLocalStorage`)

Kata kunci [`async/await`](../../../05-lampiran/glosarium.md#async-await) adalah lapisan sintaksis yang mengompilasi fungsi menjadi generator state machine berbasis Promise. Setiap fungsi `async` selalu mengembalikan `Promise<T>`, dan di Node.js modern, ingat bahwa unhandled promise rejection otomatis menghentikan proses (`--unhandled-rejections=throw`).

Selain urutan eksekusi, backend NestJS sering butuh membawa identitas `tenantId` atau `requestId` menembus belasan panggilan `await` tanpa mengubah tanda tangan seluruh helper function. Mengapa menaruh `tenantId` di variabel modul global `let currentTenant` itu fatal di Node.js? Karena saat Request A sedang berhenti menunggu di `await db.query(...)`, event loop segera menjalankan Request B pada baris fungsi yang sama dan **menimpa `currentTenant` milik A**! Untuk mencegah kontaminasi lintas request tersebut, Node.js menyediakan kelas **[`AsyncLocalStorage`](../../../05-lampiran/glosarium.md#asynclocalstorage)** dari modul bawaan `node:async_hooks` (`als.run({ requestId }, async () => ...)`). Selama kode berjalan dalam rantai `Promise`/`async` milik request tersebut, `als.getStore()` selalu mengembalikan data konteks tepat milik request itu tanpa tercampur dengan request pengguna lain yang sedang ditunggu di event loop!

### 4. Pembatalan Kooperatif dengan `AbortController`

Berbeda dari thread klasik yang sulit dihentikan di tengah jalan, di JavaScript/Node.js pembatalan dilakukan secara aman menggunakan pasangan standar **[`AbortController`](../../../05-lampiran/glosarium.md#abortcontroller)** dan properti `controller.signal` (`AbortSignal`):

- Pemanggil meneruskan `signal` ke API modern Node.js (seperti `fetch(url, { signal })`, `setTimeout(ms, val, { signal })` dari `node:timers/promises`, maupun stream pipeline) atau fungsi domain Anda sendiri (`prosesDenganAbortAsync`).
- Saat batas waktu habis atau pengguna menutup koneksi HTTP (`req.on('close', ...)`), pemanggil mengeksekusi `controller.abort(alasan)`.
- Di dalam fungsi asinkron penerima sinyal, memanggil **`signal.throwIfAborted()`** sebelum atau sesudah operasi `await` langsung menghentikan eksekusi dengan melempar error pembatalan secara bersih, atau cukup buat timer otomatis tanpa mengelola `clearTimeout` manual memakai helper statis **`AbortSignal.timeout(ms)`**.

Pada request handler HTTP di dunia nyata, sering kali ada dua sumber pembatalan sekaligus: klien memutuskan koneksi (`reqSignal`) atau sistem menetapkan batas SLA internal (`AbortSignal.timeout(3000)`). Alih-alih memasang listener manual ke kedua controller secara terpisah, gabungkan keduanya menjadi satu sinyal komposit menggunakan **`AbortSignal.any([reqSignal, AbortSignal.timeout(3000)])`**. Ketika pembatalan terjadi, blok `catch` maupun mekanisme logging observabilitas Anda dapat memeriksa properti **`signal.reason`** (yang membawa objek `DOMException` bernama `'TimeoutError'` saat waktu habis, atau pesan domain khusus saat controller klien di-abort secara eksplisit) sehingga metrik dan log produksi mampu membedakan error timeout mitra dari pembatalan oleh pengguna sendiri.

### 5. `node:worker_threads` untuk Beban CPU-Bound

Libuv di balik Node.js memang menggunakan thread pool internal berukuran default 4 thread (`UV_THREADPOOL_SIZE`) untuk operasi disk I/O (`node:fs`), DNS lookup, serta beberapa kriptografi `node:crypto`. Namun **semua kode JavaScript bisnis Anda sendiri**—seperti kalkulasi simulasi jadwal ribuan kombinasi, parsing laporan CSV 50 MB, kompresi gambar katalog, atau loop komputasi intensif—tetap berjalan di **satu thread V8 event loop**!

Untuk memindahkan komputasi CPU-bound berat tanpa memacetkan event loop utama, gunakan modul bawaan **[`node:worker_threads`](../../../05-lampiran/glosarium.md#worker-threads)**:
1. Setiap `Worker` menjalankan instance V8 independen dengan event loop tersendiri di thread OS paralel dan berkomunikasi lewat pengiriman pesan asinkron (`workerData` masuk + `parentPort.postMessage(...)` keluar).
2. Di era **Node.js 26 + TypeScript 7**, jika kode proyek Anda dapat dijalankan baik langsung dari `.ts` (native type stripping saat development/test) maupun dari hasil compile `./dist/*.js` (saat produksi), tentukan ekstensi skrip worker secara dinamis dari `import.meta.url` (`const ext = import.meta.url.endsWith('.ts') ? '.ts' : '.js'; new URL(\`./worker-hitung${ext}\`, import.meta.url)`). Dengan satu trik kecil ini, `node ./src/cli-async.ts`, `node --test`, dan `node ./dist/cli-async.js` sama-sama sukses memanggil file worker yang tepat!

Perhatikan pula biaya pertukaran data antara thread utama dan `Worker`: setiap pesan yang dikirim melalui `workerData` atau `postMessage(payload)` disalin menggunakan algoritma **structured clone**. Jika objek JSON kecil berulang kali dikirim dalam jumlah masif, biaya serialisasi antar-thread bisa menelan keuntungan paralelisme itu sendiri! Untuk payload biner berukuran besar seperti buffer berkas gambar katalog **studio-senja-rekaan** atau ekspor laporan PDF, simpan data ke dalam `ArrayBuffer` lalu sertakan ke argumen kedua **`postMessage(payload, [buffer])`** (`transferList`). Mekanisme transfer kepemilikan (zero-copy ownership transfer) ini memindahkan pointer memori secara instan dalam `O(1)` tanpa menyalin bit data sedikit pun, dengan catatan buffer asli di thread pengirim otomatis menjadi detached dan tidak lagi dapat dibaca sesudahnya.

Peta pembagian kerja antar-subsistem eksekusi di dalam satu proses Node.js dapat diringkas pada tabel berikut agar Anda tidak salah memilih alat saat merancang fitur baru:

| Jenis Pekerjaan di Backend | Mekanisme Runtime Node.js | Dampaknya ke Event Loop Utama |
| :--- | :--- | :--- |
| **HTTP `fetch`, PostgreSQL TCP, Redis** | Operasi OS epoll / kqueue / IOCP non-blocking lewat libuv | **0 blokir** — event loop bebas melayani ribuan socket lain |
| **Operasi file `fs/promises`, kompresi `zlib` async, `crypto.scrypt`** | Thread pool internal libuv (default 4 thread) | Tidak memblokir JS event loop; bisa di-tuning lewat `UV_THREADPOOL_SIZE` |
| **Loop CPU berat JS/TS, kalkulasi PDF, parsing JSON raksasa** | **Harus dipindah ke `node:worker_threads`** | Jika dijalankan di thread utama langsung melumpuhkan server; aman jika di `Worker` |

> [!IMPORTANT]
> **Di production:** Jangan pernah memakai operasi sinkron berakhiran `*Sync` (seperti `fs.readFileSync`, `zlib.gzipSync`, atau `crypto.pbkdf2Sync`) di dalam request handler HTTP NestJS! Satu panggilan sinkron 50 ms memblokir seluruh event loop untuk setiap klien yang terhubung pada pod tersebut dan membuat metrik latensi p99 melonjak tajam. Pakai varian `fs/promises` untuk I/O berkas atau `Worker` threads untuk komputasi berat.

> [!WARNING]
> **Jebakan:** Menggunakan `await` satu per satu secara berurutan di dalam loop `for (const id of daftar) { await kirimNotif(id); }` ketika request tidak saling bergantung memperpanjang latensi secara linear `O(n)`! Sebaliknya, memanggil `Promise.all` pada 10.000 item sekaligus tanpa pembatas konkurensi justru bisa menghabiskan koneksi DB atau membanjiri API mitra dengan `429 Too Many Requests`. Selalu eksekusi paralel terukur (misalnya per chunk 10–20 item) dan selalu pasangkan `clearTimeout` di blok `finally` jika membuat timer pembatalan manual bersama `AbortController` agar proses Node.js cepat keluar tanpa menunggu timer sisa menggantung!

> [!NOTE]
> **Yang baru di versi berikutnya:** **Node.js 26** menyempurnakan dukungan built-in native TypeScript execution termasuk memuat berkas `.ts` ke `node:worker_threads` secara langsung tanpa perlu bundler worker terpisah selama modul mematuhi `"erasableSyntaxOnly": true`, serta menyediakan `AbortSignal.any([...])` untuk menggabungkan sinyal timeout sistem dan sinyal pembatalan request klien menjadi satu sinyal gabungan bersih di controller NestJS 11.

---

## Praktik

Pada latihan utama ini kita membangun modul demonstrasi asinkron & konkurensi **salon-melati-rekaan & studio-senja-rekaan** di `03-nestjs/bagian-1-bahasa-typescript/13-asynchronous-dan-concurrency/kode/` yang diuji baik via eksekusi native Node.js 26 `.ts` maupun hasil build `dist/*.js`.

Konfigurasi `package.json`:

```json
{
  "name": "belajar-modul-13-async-concurrency",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "build": "tsc -p tsconfig.build.json",
    "start": "node ./src/cli-async.ts",
    "test": "node --test \"./test/*.test.ts\""
  },
  "devDependencies": {
    "@types/node": "^26.6.11",
    "typescript": "^7.0.2"
  }
}
```

Konfigurasi `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "esnext",
    "lib": ["esnext"],
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "types": ["node"],
    "strict": true,
    "allowImportingTsExtensions": true,
    "erasableSyntaxOnly": true,
    "verbatimModuleSyntax": true,
    "noEmit": true,
    "skipLibCheck": true
  },
  "include": ["src/**/*.ts", "test/**/*.ts"]
}
```

### Skrip Worker CPU-bound terpisah: `src/worker-hitung.ts`

```ts
// File: src/worker-hitung.ts
import { parentPort, workerData } from 'node:worker_threads';

interface InputHitung {
  readonly batas: number;
}

const masukan = workerData as InputHitung;
let akumulator = 0;
for (let i = 1; i <= masukan.batas; i++) {
  akumulator += i;
}
parentPort?.postMessage(akumulator);
```

### Modul orkestrasi event loop, AbortController, dan worker: `src/async-concurrency.ts`

```ts
// File: src/async-concurrency.ts
import { Worker } from 'node:worker_threads';

// 1. Pembuktian urutan Event Loop: Sync (call stack) -> Microtask queue -> Macrotask (timer queue)
export function ujiUrutanEventLoopAsync(): Promise<readonly string[]> {
  return new Promise((resolve) => {
    const jejak: string[] = [];
    setTimeout(() => {
      jejak.push('4_MACROTASK');
      resolve(jejak);
    }, 0);
    queueMicrotask(() => jejak.push('2_MICROTASK'));
    void Promise.resolve().then(() => jejak.push('3_PROMISE'));
    jejak.push('1_SYNC');
  });
}

// 2. Mengubah gaya callback klasik menjadi Promise (menghindari callback hell)
export function bungkusCallbackAsync<T>(
  pemanggil: (cb: (err: Error | null, nilai?: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    pemanggil((err, nilai) => {
      if (err) reject(err);
      else resolve(nilai as T);
    });
  });
}

// 3. Kombinator Promise (all, allSettled, race) + AbortController pembatalan kooperatif
export async function prosesDenganAbortAsync(
  langkah: readonly string[],
  signal: AbortSignal,
): Promise<number> {
  let selesai = 0;
  for (const _item of langkah) {
    signal.throwIfAborted();
    await new Promise((r) => setTimeout(r, 5));
    selesai++;
  }
  return selesai;
}

// 4. Offload pekerjaan CPU-bound ke Worker Thread terpisah agar event loop tidak macet
export function hitungDiWorkerAsync(batas: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const ekstensi = import.meta.url.endsWith('.ts') ? '.ts' : '.js';
    const workerUrl = new URL(`./worker-hitung${ekstensi}`, import.meta.url);
    const worker = new Worker(workerUrl, { workerData: { batas } });

    worker.once('message', (hasil: number) => resolve(hasil));
    worker.once('error', (err) => reject(err));
    worker.once('exit', (code) => {
      if (code !== 0) reject(new Error(`Worker berhenti dengan kode ${code}`));
    });
  });
}
```

### Entrypoint demonstrasi CLI: `src/cli-async.ts`

```ts
// File: src/cli-async.ts
import {
  bungkusCallbackAsync,
  hitungDiWorkerAsync,
  prosesDenganAbortAsync,
  ujiUrutanEventLoopAsync,
} from './async-concurrency.ts';

console.log('=== salon-melati-rekaan & studio-senja-rekaan — Async & Concurrency TS ===');

// 1. Event loop priority (Call stack -> Microtask -> Macrotask)
const urutan = await ujiUrutanEventLoopAsync();
console.log(`EventLoop=${urutan.join(' -> ')}`);

// 2. Callback -> Promise + Promise combinators (all, allSettled, race)
const hasilCallback = await bungkusCallbackAsync<string>((cb) => cb(null, 'SLOT_SIAP'));
const hasilAll = await Promise.all([Promise.resolve(10), Promise.resolve(20)]);
const hasilAllSettled = await Promise.allSettled([
  Promise.resolve('WA_OK'),
  Promise.reject(new Error('TIMEOUT')),
]);
const hasilRace = await Promise.race([
  new Promise<string>((r) => setTimeout(() => r('CEPAT'), 5)),
  new Promise<string>((r) => setTimeout(() => r('LAMBAT'), 60)),
]);
console.log(
  `Promises: cb=${hasilCallback} | all=${hasilAll[0] + hasilAll[1]} | settled=${hasilAllSettled.length} | race=${hasilRace}`,
);

// 3. AbortController cooperative cancellation
const controller = new AbortController();
controller.abort(new Error('KLIEN_PUTUS'));
let tertangkapAbort = false;
try {
  await prosesDenganAbortAsync(['A', 'B'], controller.signal);
} catch {
  tertangkapAbort = controller.signal.aborted;
}
console.log(`AbortController aborted=${tertangkapAbort}`);

// 4. Worker Threads offloading beban CPU-bound
const totalWorker = await hitungDiWorkerAsync(100);
console.log(`WorkerThreads sum(1..100)=${totalWorker}`);
```

### Pengujian unit otomatis: `test/async-concurrency.test.ts`

```ts
// File: test/async-concurrency.test.ts
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  bungkusCallbackAsync,
  hitungDiWorkerAsync,
  prosesDenganAbortAsync,
  ujiUrutanEventLoopAsync,
} from '../src/async-concurrency.ts';

describe('async-concurrency Modul 13', () => {
  it('urutan event loop menempatkan microtask & promise sebelum macrotask timer', async () => {
    const urutan = await ujiUrutanEventLoopAsync();
    assert.deepEqual(urutan, ['1_SYNC', '2_MICROTASK', '3_PROMISE', '4_MACROTASK']);
  });

  it('bungkusCallbackAsync dan AbortController bekerja deterministik', async () => {
    const ok = await bungkusCallbackAsync<number>((cb) => cb(null, 42));
    assert.equal(ok, 42);

    const ac = new AbortController();
    ac.abort();
    await assert.rejects(() => prosesDenganAbortAsync(['A'], ac.signal));
  });

  it('hitungDiWorkerAsync menghitung penjumlahan CPU-bound di worker thread terpisah', async () => {
    const sum = await hitungDiWorkerAsync(100);
    assert.equal(sum, 5050);
  });
});
```

Jalankan pemeriksaan typecheck, build, test, dan program langsung via `pwsh -NoProfile -File .\kode\uji.ps1`. Output `node ./src/cli-async.ts`:

```text
=== salon-melati-rekaan & studio-senja-rekaan — Async & Concurrency TS ===
EventLoop=1_SYNC -> 2_MICROTASK -> 3_PROMISE -> 4_MACROTASK
Promises: cb=SLOT_SIAP | all=30 | settled=2 | race=CEPAT
AbortController aborted=true
WorkerThreads sum(1..100)=5050
```

Perhatikan baris pertama dan baris keempat: walaupun `setTimeout(..., 0)` didaftarkan di paling atas fungsi `ujiUrutanEventLoopAsync`, V8 selalu menguras `queueMicrotask` (`2_MICROTASK`) dan `Promise.resolve().then(...)` (`3_PROMISE`) terlebih dahulu baru mengeksekusi callback timer (`4_MACROTASK`). Sementara pada baris keempat, Node.js 26 langsung memuat berkas `src/worker-hitung.ts` di thread pekerja paralel (dan `./dist/worker-hitung.js` saat mode compiled) sehingga event loop utama tidak sedikit pun terhambat.

---

## Konvensi & best practice production

1. **Bebaskan event loop dari segala operasi sinkron I/O dan komputasi berat**: pilih `fs/promises` untuk akses file dan delegasikan parsing data besar, PDF rendering, atau hashing berat ke `Worker` pool (seperti Piscina atau pool worker terbatas) alih-alih melakukannya di controller.
2. **Gunakan `Promise.all` atau batch paralel terukur untuk query independen**, jangan menulis `await` berurutan di dalam loop apabila pemanggilan antar-item tidak saling bergantung.
3. **Teruskan `AbortSignal` sepanjang pemanggilan jaringan dan batch internal** disertai `clearTimeout` pada blok `finally` saat memakai timer manual agar tidak ada handle timer tersisa sesudah pekerjaan selesai lebih cepat.
4. **Pastikan setiap worker thread memasang listener `'error'` maupun `'exit'`**, karena worker yang mengalami exception tak tertangani jika tidak didengarkan listener-nya akan membuat Promise pembungkus menggantung selamanya tanpa pernah `resolve` maupun `reject`!
5. **Gunakan `AsyncLocalStorage` untuk menyimpan metadata request seperti correlation ID dan kode tenant** agar terbaca konsisten di logger layanan NestJS tanpa menambah parameter ekstra ke setiap method utilitas.
6. **Gunakan `AbortSignal.timeout(ms)` atau helper Node `timers/promises` (`setTimeout(ms, val, { signal })`)**, serta pastikan selalu memanggil `clearTimeout` di blok `finally` setiap kali memakai `setTimeout` manual agar event loop Node langsung bersih segera setelah pekerjaan tuntas.
7. **Pahami bahwa `AbortController.abort()` bersifat kooperatif**: memanggil `.abort()` tidak menghentikan loop sinkron atau worker secara paksa di tengah baris; setiap langkah asinkron harus secara eksplisit memeriksa `signal.throwIfAborted()` atau meneruskan `{ signal }` ke API jaringan `fetch` agar pembatalan benar-benar memutus koneksi!

---

## Kesalahan umum (anti-pattern)

### 1. Memblokir event loop dengan `while` berat atau `JSON.parse` berpuluh-puluh megabyte di handler HTTP

Satu request yang menjalankan loop sinkron berat selama ratusan milidetik menurunkan throughput seluruh server menjadi satu digit request per detik karena event loop sama sekali tidak dapat berpindah ke koneksi lain sampai call stack fungsi tersebut kosong kembali.

### 2. Membuat antipola `Promise` konstruktor berlebihan dan lupa `reject` (Explicit Promise Construction Antipattern)

```ts
// Pseudo-code (salah — membungkus fungsi async yang SUDAH mengembalikan Promise!)
function ambilJadwalSalah(): Promise<string> {
  return new Promise((resolve) => {
    ambilJadwalAsliAsync().then((v) => resolve(v)); // Jika gagal, error ditelan & hang selamanya!
  });
}
```

Membungkus sesuatu yang sudah berupa Promise di dalam `new Promise(...)` sangat rentan melupakan pemanggilan `reject(err)` saat terjadi kegagalan. Gunakan `new Promise(...)` **hanya** saat menjembatani API lama berbasis callback/event (seperti `Worker` atau fungsi `cb(err, res)`), sedangkan di tempat lain langsung kembalikan `ambilJadwalAsliAsync()`.

### 3. Mengakali concurrency dengan `await` di dalam `Array.prototype.forEach(...)`

Method `.forEach(async (item) => { await simpan(item); })` **tidak menunggu** callback `async` di dalamnya! Baris kode sesudah `.forEach` akan berjalan lebih dulu sebelum satu pun penyimpanan selesai, dan rejection di dalamnya mudah menjadi unhandled rejection liar. Gunakan `for (const item of daftar)` bila memang harus berurutan, atau `await Promise.allSettled(daftar.map(...))` bila dijalankan paralel.

### 4. Menciptakan ribuan `new Worker(...)` baru per request HTTP

Menyalakan thread V8 `Worker` baru untuk setiap HTTP request memakan waktu puluhan milidetik startup dan beberapa megabyte RAM per worker. Di produksi, buatlah pool pekerja persisten berukuran sesuai jumlah core CPU (`os.availableParallelism()`) yang digunakan ulang antar-tugas!

### 5. Menyimpan state permintaan HTTP di variabel modul global (`let tenantSaatIni`)

Menulis `let tenantSaatIni = req.tenantId;` lalu melakukan `await prisma.booking.findMany(...)` menciptakan race condition antar-request di atas satu thread event loop: sementara Request 1 menunggu PostgreSQL, Request 2 menimpa variabel global itu menjadi miliknya sehingga audit log Request 1 tercatat atas nama tenant lain. Gunakan selalu `AsyncLocalStorage` dari `node:async_hooks`.

### 6. Lupa membersihkan timer atau event listener saat membungkus API asinkron dengan `AbortController`

Ketika Anda memasang `setTimeout(() => controller.abort(), batasMs)` untuk menjaga batas SLA pemanggilan jaringan atau batch webhook lalu operasi utamanya ternyata selesai dalam 5 milidetik, timer `batasMs` tetap terdaftar hidup di libuv hingga waktunya habis kecuali dibersihkan lewat `clearTimeout(timer)` di dalam blok `finally`! Pada aplikasi produksi yang memproses ratusan request per detik, ribuan timer yatim yang menumpuk menghabiskan memori dan menahan skrip CLI maupun worker container tetap hidup beberapa detik ekstra saat hendak berhenti. Pakai selalu `try { ... } finally { clearTimeout(timer); }` atau `AbortSignal.timeout(batasMs)`.

---

## Di dunia nyata

Pada layanan **NestJS 11** dan **Node.js 26** untuk **salon-melati-rekaan & studio-senja-rekaan**, pola konkurensi modul ini menjaga respons API tetap stabil bahkan saat jam ramai akhir pekan:

1. **Non-Blocking Controller & Agregasi Paralel (`Promise.all` + `AbortSignal`)**: Endpoint dashboard admin mengumpulkan ringkasan jadwal salon, status antrean studio foto, dan statistik kupon melalui tiga query paralel Prisma/Redis menggunakan `Promise.all`, sambil menggabungkan sinyal timeout HTTP dengan `req.on('close')` via `AbortController` agar query batal bila admin menutup tab.
2. **Batch Notifikasi Pengingat Aman (`Promise.allSettled`)**: Job pengingat jadwal WhatsApp memproses daftar pelanggan dalam batch paralel memakai `Promise.allSettled` supaya nomor telepon bermasalah tetap tercatat untuk dikirim ulang tanpa menghentikan pengiriman pesan bagi ratusan pelanggan lain.
3. **Pelacakan Request dengan `AsyncLocalStorage` + Offloading Worker Threads**: Middleware NestJS membungkus setiap HTTP request di `AsyncLocalStorage` yang menyimpan `tenantId` & `traceId` bagi logger Pino, sedangkan pembuatan laporan rekap PDF bulanan berukuran besar didelegasikan ke `node:worker_threads` agar latency p95 request pemesanan pelanggan tidak pernah tersendat.

```
HTTP Request masuk ke Event Loop NestJS / Node.js 26
  └─► AsyncLocalStorage.run({ traceId, tenantId })
        ├─► Query paralel ringan -> Promise.all / Promise.allSettled + AbortSignal
        └─► Komputasi berat (PDF/enkripsi) -> node:worker_threads (Thread OS Paralel)
              └─► Event loop tetap bebas melayani pemesanan slot lain (< 10 ms)
```

Selain kestabilan saat jam sibuk, strategi ini terhubung langsung ke mekanisme **graceful shutdown** di kontainer Docker atau Kubernetes: ketika sinyal `SIGTERM` diterima oleh NestJS, aplikasi berhenti menerima request baru, meneruskan pembatalan lewat `AbortController` ke pekerjaan latar belakang yang tersisa, menunggu seluruh transaksi database dan timer dibersihkan (`clearTimeout`), lalu menutup pool Worker thread secara teratur sebelum proses Node keluar dengan kode `0`.

---

## Latihan

Kerjakan keempat latihan mandiri di bawah ini lalu uji seluruhnya melalui `tsc` dan `node --test` memakai `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · Prioritas Call Stack, Microtask, dan Macrotask (`event-loop-microtask.ts`)**: Buat fungsi `rekamUrutanLoopAsync()` yang mendaftarkan `setTimeout(..., 0)` terlebih dahulu, disusul `queueMicrotask(...)`, dan operasi sinkron, lalu kembalikan urutan eksekusinya.
   *Kriteria selesai:* Hasil pengembalian selalu tepat `['SYNC', 'MICRO', 'MACRO']` dan lulus `node --test`. Pembanding: [Latihan 1](./solusi/latihan-1/event-loop-microtask.ts) dan [test latihan 1](./solusi/latihan-1/event-loop-microtask.test.ts).

2. **Latihan 2 · Kombinator Paralel `Promise.all` & `Promise.race` (`promise-combinators.ts`)**: Implementasikan `gabungLayananParalel()` yang menjumlahkan dua promise nominal (`150_000` dan `200_000`) via `Promise.all` dan memilih hasil cabang `Promise.race` antara delay `5 ms` (`'PRIM'`) vs `50 ms` (`'SEC'`).
   *Kriteria selesai:* Fungsi mengembalikan `{ total: 350_000, tercepat: 'PRIM' }` serta lulus `tsc` dan `node --test`. Pembanding: [Latihan 2](./solusi/latihan-2/src/promise-combinators.ts) dan [test latihan 2](./solusi/latihan-2/test/promise-combinators.test.ts).

3. **Latihan 3 · `AbortController` & `node:worker_threads` (`abort-dan-worker.ts`)**: Buat helper `jalankanDenganAbort(signal)` memakai `signal.throwIfAborted()` serta `jumlahDiWorker(angka)` yang melempar kalkulasi array angka ke skrip worker `worker-kali.ts` (atau `.js` pasca-build) secara ekstensi-sadar dari `import.meta.url`.
   *Kriteria selesai:* Signal yang di-abort menolak Promise, dan `jumlahDiWorker([10, 20, 30])` mengembalikan `60` pada unit test. Pembanding: [Latihan 3](./solusi/latihan-3/src/abort-dan-worker.ts) dan [test latihan 3](./solusi/latihan-3/test/abort-dan-worker.test.ts).

4. **Latihan 4 · Program CLI Pengiriman Batch dengan Timeout `AbortController` (`batch-notif-cli.ts`)**: Implementasikan `kirimBatchNotifAsync(batasMs, daftarId)` dengan timeout timer + `AbortController` (wajib `clearTimeout` pada `finally`), mencetak `NOTIF_OK terkirim=2` (`exit 0`) untuk batas waktu cukup atau `BATCH_DIBATALKAN` ke stderr (`exit 2`) saat timeout terlewati.
   *Kriteria selesai:* Input CLI `500` mencetak `NOTIF_OK terkirim=2` (exit `0`), sedangkan `1` ms keluar dengan exit code `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/batch-notif-cli.ts) dan [test latihan 4](./solusi/latihan-4/test/batch-notif-cli.test.ts).

---

## Ringkasan

- Pahami urutan eksekusi [event loop](../../../05-lampiran/glosarium.md#event-loop) Node.js 26: seluruh frame sinkron berjalan lebih dulu, disusul pengurasan penuh antrean [microtask](../../../05-lampiran/glosarium.md#microtask) (`queueMicrotask`, `.then()`), baru fase timer macrotask (`setTimeout`).
- Orkestrasikan [Promise](../../../05-lampiran/glosarium.md#promise) paralel dengan `Promise.all`, `Promise.allSettled`, `Promise.race`, serta [async/await](../../../05-lampiran/glosarium.md#async-await), dan jangan pernah memanggil `.forEach(async ...)` atau operasi sinkron I/O di request handler server.
- Gunakan [AbortController](../../../05-lampiran/glosarium.md#abortcontroller) dan `AbortSignal` untuk menghentikan tugas maupun panggilan HTTP yang sudah tidak diperlukan lagi, serta manfaatkan [AsyncLocalStorage](../../../05-lampiran/glosarium.md#asynclocalstorage) untuk menjaga konteks request lintas jeda `await`.
- Pindahkan komputasi CPU-bound berat ke thread OS terpisah memakai [worker threads](../../../05-lampiran/glosarium.md#worker-threads) (`node:worker_threads`) agar event loop aplikasi NestJS selalu gesit melayani permintaan klien baru.
- Selalu waspadai operasi sinkron (`*Sync`), `.forEach(async ...)`, maupun penyimpanan status request pada variabel global modul; gantikan dengan aliran promise terkendali, `for...of`, pembatasan batch paralel, dan `AsyncLocalStorage` terisolasi per request.

---

## Referensi resmi

- [Node.js Documentation — The Node.js Event Loop & Timers](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [MDN Web Docs — Using Promises & `AbortController`](https://developer.mozilla.org/en-US/docs/Web/API/AbortController)
- [Node.js Documentation — Worker threads (`node:worker_threads`)](https://nodejs.org/api/worker_threads.html)
- [Node.js Documentation — Asynchronous context tracking (`AsyncLocalStorage`)](https://nodejs.org/api/async_context.html)

---

← [12 · Pattern matching & fitur modern](../12-pattern-matching-dan-fitur-modern/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [14 · Package, build tool & struktur project](../14-package-build-tool-dan-struktur-project/README.md) →
