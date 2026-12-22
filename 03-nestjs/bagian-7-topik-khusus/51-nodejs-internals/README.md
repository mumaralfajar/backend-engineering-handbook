# Modul 51 — Node.js Internals di NestJS

> **Track:** NestJS (TypeScript) · **Bagian VII:** Topik khusus track · **Level:** Lanjut · **Estimasi:** ±6 jam
>
> **Prasyarat:** [Modul 50 · Multi-tenancy lanjutan](../50-multi-tenancy-lanjutan/README.md), dasar `async`/`await` dan TypeScript di NestJS

Di sebagian besar aplikasi CRUD harian, abstraksi NestJS dan ORM membuat Anda jarang memikirkan apa yang terjadi di bawah lapisan HTTP controller. Namun begitu **AntreRapi (PT Antre Rapi Nusantara)** melayani ratusan salon dan klinik secara bersamaan dengan kebutuhan ekspor laporan booking ratusan ribu baris, pemrosesan lampiran biner, serta penyimpanan cache per tenant di memori proses, pemahaman terhadap runtime Node.js menjadi pembeda antara layanan yang stabil dan layanan yang mendadak timeout atau crash karena `ERR_OUT_OF_MEMORY`.

Modul ini membedah cara kerja internal Node.js 26 LTS yang menjadi fondasi NestJS 12: bagaimana [event loop](../../../05-lampiran/glosarium.md#event-loop) dan [libuv](../../../05-lampiran/glosarium.md#libuv) mengatur eksekusi konkuren di satu thread JavaScript, bagaimana membangun [stream](../../../05-lampiran/glosarium.md#stream) dengan [backpressure](../../../05-lampiran/glosarium.md#backpressure) agar pemakaian memori tetap terkendali saat ekspor besar, bagaimana mengolah `Buffer` UTF-8 multi-byte secara aman, serta bagaimana mendeteksi dan mendiagnosis [memory leak](../../../05-lampiran/glosarium.md#memory-leak) lewat [heap dump](../../../05-lampiran/glosarium.md#heap-dump) dan `node:perf_hooks`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menjelaskan urutan fase [event loop](../../../05-lampiran/glosarium.md#event-loop) Node.js beserta prioritas pengurasan [microtask](../../../05-lampiran/glosarium.md#microtask) (`process.nextTick` dan `Promise`) serta membedakan tugas yang berjalan di OS kernel, [thread pool](../../../05-lampiran/glosarium.md#thread-pool) libuv, dan [worker threads](../../../05-lampiran/glosarium.md#worker-threads).
2. Merancang pipeline [stream](../../../05-lampiran/glosarium.md#stream) (`Readable`, `Transform`, `Writable`) menggunakan `stream/promises` `pipeline()` dengan [backpressure](../../../05-lampiran/glosarium.md#backpressure) dan `highWaterMark` yang tepat agar memori proses tetap datar saat mengekspor data besar.
3. Mengolah data biner dan teks `Buffer` secara aman tanpa membocorkan memori proses (`Buffer.alloc` dibandingkan `Buffer.allocUnsafe`) maupun merusak karakter [UTF-8](../../../05-lampiran/glosarium.md#utf-8) multi-byte yang terbelah di antara chunk dengan `StringDecoder`.
4. Mengimplementasikan pembatasan kapasitas cache in-memory (`BoundedTenantCache`) sekaligus membedakan strategi eviction FIFO-on-write dari LRU sejati untuk mencegah pertumbuhan [heap](../../../05-lampiran/glosarium.md#heap) tanpa batas.
5. Mengonfigurasi pemantauan lag event loop dengan `monitorEventLoopDelay()` dari `node:perf_hooks` sepanjang siklus hidup modul NestJS dan membaca perbedaan antara `rss`, `heapUsed`, `heapTotal`, serta `external`.
6. Mendiagnosis [memory leak](../../../05-lampiran/glosarium.md#memory-leak) melalui perbandingan beberapa [heap dump](../../../05-lampiran/glosarium.md#heap-dump) (`v8.writeHeapSnapshot()`) dan membuktikan perilaku internals lewat unit test serta test integrasi Supertest.

## Konsep

### Masalah yang diselesaikan

Bayangkan pagi awal bulan di **AntreRapi (PT Antre Rapi Nusantara)**. Lima pemilik usaha tier Business hampir bersamaan menekan tombol **Ekspor CSV Booking** untuk rekonsiliasi keuangan dan pemenuhan hak akses pelanggan sesuai UU PDP. Setiap tenant memiliki sekitar 100.000 baris booking. Jika endpoint NestJS menulis `const rows = await db.booking.findMany(...)`, menggabungkannya menjadi satu string CSV besar dengan `.map(...).join('\n')`, lalu memanggil `res.send(csv)`, proses Node.js mengalokasikan ratusan megabyte string di [heap](../../../05-lampiran/glosarium.md#heap) [V8](../../../05-lampiran/glosarium.md#v8) beserta salinan `Buffer` off-heap. Pada container Cloud Run berbatas 512 MB, lima request konkuren tersebut cukup memicu OOM kill yang menjatuhkan tenant lain yang hanya mengecek jadwal slot hari ini.

Tiga kelas masalah lain juga berakar pada sifat single-threaded dan manajemen memori Node.js:

1. **Event loop terblokir:** operasi sinkron CPU-bound, serialisasi JSON raksasa, atau rekursi `process.nextTick()` menahan seluruh request HTTP, health check Kubernetes, hingga timer koneksi database.
2. **Pemotongan byte UTF-8 tidak sadar batas karakter:** saat stream membaca berkas CSV atau catatan pelanggan dalam potongan `Buffer`, karakter seperti simbol `€` atau emoji dapat terbelah di batas chunk dan berubah menjadi karakter pengganti `�` (`U+FFFD`).
3. **Kebocoran memori perlahan:** cache `new Map()` global tanpa batas ukuran atau event listener yang tidak pernah dilepas membuat RSS naik terus hingga pod di-restart berkala.

Perlu dicatat sejak awal bahwa project contoh `kode/antrerapi-internals/` merupakan simulasi lokal offline tanpa koneksi PostgreSQL atau object storage live: sumber stream memakai generator in-memory dan sink hanya menghitung `bytesWritten` agar seluruh konsep bisa diuji deterministik. Cara menghubungkannya ke cursor database nyata dan HTTP response langsung dibahas pada bagian **Konvensi & best practice production**.

### Fase event loop, microtask queue, dan prioritas eksekusi

NestJS berjalan di atas satu thread JavaScript utama. Konkurensi tinggi Node.js tidak berasal dari model thread-per-request, melainkan dari **event loop** yang dikelola [libuv](../../../05-lampiran/glosarium.md#libuv). Selama request menunggu I/O jaringan (PostgreSQL, Redis, atau API payment gateway), OS kernel memberi tahu libuv hanya ketika socket siap sehingga satu thread sanggup melayani ribuan koneksi aktif sekaligus.

Pada setiap putaran, event loop melewati enam fase berurutan:

1. **Timers:** menjalankan callback `setTimeout()` dan `setInterval()` yang ambang waktunya sudah lewat. Delay adalah batas *minimum*, bukan jaminan tepat waktu jika fase sebelumnya sibuk.
2. **Pending callbacks:** menjalankan callback I/O tertentu yang ditunda dari iterasi sebelumnya, misalnya sebagian error TCP tingkat sistem.
3. **Idle, prepare:** dipakai internal oleh libuv sebelum polling I/O.
4. **Poll:** mengambil event I/O baru, menjalankan callback jaringan yang siap, dan dapat menunggu sebentar bila antrean timers serta check kosong.
5. **Check:** menjalankan callback dari `setImmediate()`.
6. **Close callbacks:** menjalankan callback penutupan resource, misalnya `socket.on('close', ...)`.

Di luar enam fase tersebut ada dua antrean **microtask**: `process.nextTick` dan `Promise` (ECMAScript). Setiap kali kontrol berpindah antarfase atau selesai menjalankan satu callback, runtime menguras habis `process.nextTick` terlebih dahulu, lalu menguras habis `Promise`.

```mermaid
flowchart LR
    T["Timers (setTimeout)"] --> PC["Pending Callbacks"]
    PC --> PL["Poll (I/O Jaringan)"]
    PL --> CH["Check (setImmediate)"]
    CH --> CL["Close Callbacks"]
    CL --> T
    MT["Microtasks: nextTick lalu Promise"] -. "dikuras di sela fase" .-> PL
    MT -. "dikuras di sela fase" .-> CH
```

Konsekuensi praktisnya penting saat men-debug urutan eksekusi:

- **Di dalam callback I/O (fase poll)**, `setImmediate()` selalu berjalan lebih dulu daripada `setTimeout(..., 0)` karena fase setelah `poll` adalah `check`. Di luar I/O (top-level), urutan keduanya bergantung pada kecepatan startup proses.
- **Rekursi `process.nextTick()` menyebabkan I/O starvation:** karena antrean wajib kosong sebelum lanjut ke `poll`, pemanggilan berantai tanpa akhir membekukan server tanpa loop `while (true)`.
- **Memecah pekerjaan panjang:** `setImmediate()` lebih aman daripada `queueMicrotask()` atau `Promise.resolve().then(...)` bila tujuannya memberi ruang bagi I/O masuk.

Pola ini dibuktikan langsung oleh `solusi/latihan-1/event-loop-order.test.ts`: di dalam `setTimeout(..., 0)`, kode sinkron (`sync`) selesai lebih dulu, disusul `nextTick`, lalu `promise`, dan terakhir `immediate` di fase `check`.

### Thread pool libuv dan batas operasi non-blocking

OS kernel menyediakan API I/O non-blocking yang seragam (`epoll`, `kqueue`, `IOCP`) terutama untuk **socket jaringan**. Untuk operasi sistem berkas, kriptografi CPU, dan DNS resolver sistem operasi, libuv memakai [thread pool](../../../05-lampiran/glosarium.md#thread-pool) internal berisi **4 worker thread secara default**. Ukurannya dapat diubah lewat environment variable `UV_THREADPOOL_SIZE` (maksimum 1024).

| Jenis operasi di Node.js | Tempat eksekusi | Dampak jika jenuh |
|---|---|---|
| HTTP, TCP, TLS, socket PostgreSQL/Redis | OS kernel async I/O | Skala ribuan koneksi; terbatas lag event loop |
| `fs.*` async (umumnya) | Thread pool libuv | Antrean baca/tulis file tertahan |
| `dns.lookup()` | Thread pool libuv | Request keluar ke domain eksternal melambat |
| `crypto.scrypt()`, `crypto.pbkdf2()`, `zlib.*` | Thread pool libuv | Hashing/kompresi menunda `fs` dan `dns.lookup` |
| Kalkulasi JS sinkron | Main thread V8 | Seluruh request HTTP berhenti sementara |
| Komputasi CPU-bound terisolasi | [Worker threads](../../../05-lampiran/glosarium.md#worker-threads) | Memakai core lain tanpa memblokir event loop |

Jebakan paling umum di backend **AntreRapi** adalah **thread pool starvation**: jika empat thread libuv terpakai penuh oleh `crypto.scrypt()` dan kompresi `zlib.gzip()`, panggilan `dns.lookup()` ke payment gateway ikut mengantre ratusan milidetik meski event loop sendiri terlihat luang.

Untuk mengatasinya: pertahankan I/O jaringan di event loop dengan timeout ketat; evaluasi kenaikan `UV_THREADPOOL_SIZE` (misalnya `8` pada host 4–8 core) *setelah* pengukuran nyata dan set sebelum operasi pool pertama; pindahkan kerja CPU-bound murni ke `node:worker_threads` atau proses worker BullMQ terpisah; serta gunakan DNS caching hati-hati atau `dns.promises.resolve4()` bila tidak membutuhkan resolver `/etc/hosts`.

### Streams, highWaterMark, dan backpressure

**Stream** (`node:stream`) memproses data per chunk tanpa memuat seluruh payload ke memori. Empat tipe utamanya adalah `Readable` (sumber data), `Writable` (tujuan data), `Duplex` (baca-tulis independen seperti socket TCP), dan `Transform` (mengubah data sambil mengalir, misalnya row ke CSV atau `zlib.createGzip()`).

Stream saja tidak otomatis mencegah OOM karena produsen (mis. query PostgreSQL di jaringan VPC) sering jauh lebih cepat daripada konsumen (mis. ponsel user di jaringan seluler). Kontrol laju agar selisih tersebut tidak menumpuk di memori disebut **backpressure**. Setiap stream memiliki ambang buffer bernama `highWaterMark`. Hasil verifikasi langsung di Node.js `v26.13.0` menunjukkan nilai default `getDefaultHighWaterMark(false)` untuk byte mode adalah **16.384 byte (16 KiB)**, sedangkan `getDefaultHighWaterMark(true)` untuk **object mode** adalah **16 object** (bukan byte).

```mermaid
flowchart LR
    SRC["Readable: Cursor DB (objectMode, hwm: 16)"] -->|"push row"| TR["Transform: Object ke CSV (writableObjectMode)"]
    TR -->|"write chunk"| SINK["Writable: HTTP Response / Sink (hwm: 64)"]
    SINK -. "buffer penuh -> return false" .-> TR
    TR -. "pause() sampai drain" .-> SRC
```

Siklus backpressure berjalan berantai: ketika buffer internal `Writable` mencapai `highWaterMark`, `writable.write(chunk)` mengembalikan `false`. Produsen memanggil `pause()` dan berhenti menarik baris dari database hingga buffer konsumen kembali lapang dan memancarkan event `'drain'`, lalu produsen memanggil `resume()`.

Karena pengelolaan manual rawan bug, gunakan **`pipeline()` dari `node:stream/promises`**, bukan `.pipe()` klasik. `pipeline()` otomatis menyalurkan backpressure, meneruskan error dari stream mana pun ke satu promise, menghancurkan seluruh stream lain saat terjadi error atau selesai lebih awal (mencegah file descriptor bocor), serta mendukung `AbortSignal` ketika client memutus koneksi HTTP.

Waspadai juga object mode: `highWaterMark: 16` pada object berukuran 2 MB menahan 32 MB per stage, dikalikan jumlah request konkuren. Di `kode/antrerapi-internals/src/node-internals.service.ts`, `source` (generator in-memory) dan `sink` (penghitung `bytesWritten`) merupakan simulasi offline; di production keduanya diganti cursor PostgreSQL dan HTTP response langsung atau multipart upload ke SeaweedFS.

### Buffer, alokasi off-heap, dan UTF-8 multi-byte dengan StringDecoder

`Buffer` (subclass `Uint8Array`) mengalokasikan byte mentah di luar heap V8 (metrik `external`), tetapi tetap dihitung dalam total `rss` proses. Pahami tiga factory utamanya:

1. **`Buffer.alloc(size)`:** mengalokasikan memori dan mengisinya dengan nol (zero-fill). Aman karena tidak pernah membocorkan sisa data memori request sebelumnya.
2. **`Buffer.allocUnsafe(size)`:** mengambil potongan dari memory pool internal (`Buffer.poolSize` default 8192 byte) tanpa zero-fill. Lebih cepat, tetapi berisiko memaparkan sisa token JWT, password, atau data pelanggan jika tidak ditimpa penuh sebelum dibaca.
3. **`Buffer.from(input, encoding)`:** menyalin string atau array byte. Untuk mengukur ukuran payload string UTF-8, selalu pakai `Buffer.byteLength(str, 'utf8')`, bukan `str.length` (contoh: `'€'.length` adalah `1`, tetapi ukuran UTF-8-nya `3` byte: `0xE2 0x82 0xAC`).

Perhatikan dua jebakan lain. Pertama, `buf.subarray(start, end)` adalah view zero-copy yang masih menahan referensi `ArrayBuffer` induk; menyimpan irisan 16 byte dari buffer 10 MB ke cache jangka panjang akan menahan seluruh 10 MB di memori—salin dulu dengan `Buffer.from(slice)` jika perlu disimpan. Kedua, chunk stream dapat memotong karakter UTF-8 multi-byte di tengah urutan byte-nya. Memanggil `chunk.toString('utf8')` langsung akan menghasilkan karakter rusak `�` (`U+FFFD`). Gunakan **`StringDecoder('utf8')`** dari `node:string_decoder` yang menahan sisa byte belum lengkap antar-chunk, lalu panggil `decoder.end()` di akhir stream.

### Memory leak, garbage collection V8, dan investigasi heap snapshot

Metrik `process.memoryUsage()` membantu membedakan pemakaian normal dari kebocoran memori:

| Metrik | Arti | Sinyal bahaya |
|---|---|---|
| `rss` | Total memori fisik proses (code, stack, heap, buffer native) | Naik melewati batas container dan tidak turun saat idle |
| `heapTotal` | Ruang heap yang sedang dipesan V8 dari OS | Naik tajam terus mengikuti `heapUsed` |
| `heapUsed` | Memori object JS aktif saat ini | Pola tangga naik setelah setiap siklus GC |
| `external` | Memori object C++ yang terikat ke JS (`Buffer`, `ArrayBuffer`) | Tidak turun setelah stream/upload selesai |
| `arrayBuffers` | Sub-bagian `external` khusus `ArrayBuffer` dan `SharedArrayBuffer` | Bertahan tinggi meski request sudah berakhir |

V8 memakai GC generasional: **Young Generation** dibersihkan cepat oleh Scavenger, sedangkan **Old Generation** dibersihkan oleh Mark-Sweep-Compact yang lebih mahal. **Memory leak** terjadi saat object tidak terpakai masih terhubung ke GC root—paling sering akibat `Map`/`Set` global tanpa batas, event listener yang tidak dilepas (`MaxListenersExceededWarning` di atas 10 listener), closure yang menangkap `req`/`res` besar, atau `setInterval` yang lupa dibersihkan.

Pada `kode/antrerapi-internals/src/node-internals.service.ts`, method `putBoundedCache` membatasi jumlah entri `Map` dengan menghapus key yang sudah ada sebelum menulis ulang dan menggusur key terdepan (`keys().next().value`). Karena belum memiliki method `get()` yang menyegarkan urutan saat dibaca, ini adalah **FIFO-on-write**, bukan LRU sejati. Di deployment multi-replika seperti Cloud Run, cache lokal juga tidak dibagi antar-instance; gunakan Redis untuk state bersama.

Untuk menemukan leak, gunakan teknik **tiga heap snapshot** dengan `v8.writeHeapSnapshot()`: lakukan warm-up lalu ambil snapshot 1; jalankan beban kerja berulang lalu ambil snapshot 2; ulangi beban yang sama lalu ambil snapshot 3. Bandingkan di Chrome DevTools → tab **Memory** → **Objects allocated between Snapshot 1 and Snapshot 2** yang masih hidup di snapshot 3, lalu periksa pohon **Retainers**.

Untuk pemantauan berkelanjutan, gunakan `monitorEventLoopDelay()` dari `node:perf_hooks` yang merekam delay dalam nanodetik via HDRHistogram. Histogram baru mengumpulkan sampel *setelah* `.enable()` dan melewati putaran event loop. Di demo minimal `sampleDiagnostics()`, `enable()` langsung diikuti `disable()` secara sinkron—pengujian langsung di Node.js `v26.13.0` mengonfirmasi `histogram.mean` bernilai `NaN` sehingga JSON menampilkan `eventLoopMeanMs: null`. Di production, simpan satu instance histogram aktif selama lifecycle modul NestJS (`OnModuleInit` / `OnModuleDestroy`).

## Praktik

Kita akan menelusuri implementasi nyata di folder `kode/antrerapi-internals/` langkah demi langkah, memverifikasi setiap detail terhadap kode sumber aktual, lalu menjalankan suite test dan latihan mandiri.

### Langkah 1 · Menyiapkan dan memeriksa struktur project

Struktur project NestJS 12 di modul ini dibuat ringkas agar Anda dapat fokus pada perilaku runtime Node.js tanpa distraksi boilerplate infrastruktur:

```text
51-nodejs-internals/
├── kode/
│   ├── uji.ps1
│   └── antrerapi-internals/
│       ├── package.json
│       ├── pnpm-lock.yaml
│       ├── tsconfig.json
│       ├── tsconfig.build.json
│       ├── vitest.config.ts
│       ├── src/
│       │   ├── app.module.ts
│       │   ├── main.ts
│       │   ├── internals.controller.ts
│       │   └── node-internals.service.ts
│       └── test/
│           └── node-internals.spec.ts
└── solusi/
    ├── latihan-1/
    ├── latihan-2/
    ├── latihan-3/
    └── latihan-4/
```

File `kode/antrerapi-internals/package.json` mem-pin versi dependency secara eksplisit dengan mode ESM (`"type": "module"`):

```json
{
  "name": "antrerapi-internals",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "scripts": {
    "build": "tsc -p tsconfig.build.json",
    "typecheck": "tsc --noEmit",
    "test": "vitest run"
  },
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2",
    "zod": "4.6.7"
  },
  "devDependencies": {
    "@nestjs/testing": "12.6.3",
    "@swc/core": "1.16.30",
    "@types/node": "26.6.11",
    "@types/supertest": "7.2.1",
    "supertest": "7.3.2",
    "typescript": "7.0.2",
    "unplugin-swc": "2.0.0",
    "vitest": "5.1.2"
  }
}
```

Perhatikan `tsconfig.json` menggunakan `"target": "es2024"`, `"module": "nodenext"`, `"moduleResolution": "nodenext"`, dan `"strict": true`. Karena memakai `nodenext`, semua import lokal relatif di file TypeScript menyertakan ekstensi `.js` (misalnya `./node-internals.service.js`). Sementara itu, `vitest.config.ts` memakai `unplugin-swc` agar dekorator NestJS dan metadata `emitDecoratorMetadata` tetap bekerja mulus saat menjalankan test di Vitest 5.

### Langkah 2 · Membangun stream ekspor CSV dengan backpressure di NodeInternalsService

Di `kode/antrerapi-internals/src/node-internals.service.ts`, method `streamCsvWithBackpressure` mendemonstrasikan rantai `Readable` → `Transform` → `Writable` yang dihubungkan dengan `stream/promises` `pipeline()`:

```typescript
// File: src/node-internals.service.ts
import { Injectable } from '@nestjs/common';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export interface BookingCsvRow {
  id: string;
  tenantSlug: string;
  amountIdr: number;
}

@Injectable()
export class NodeInternalsService {
  private readonly maxCacheEntries = 3;
  private readonly boundedCache = new Map<string, string>();

  async streamCsvWithBackpressure(rowCount: number): Promise<{ totalRows: number; bytesWritten: number }> {
    let generated = 0;
    const source = new Readable({
      objectMode: true,
      highWaterMark: 16,
      read() {
        if (generated >= rowCount) {
          this.push(null);
          return;
        }
        generated++;
        const row: BookingCsvRow = {
          id: `BK-${generated}`,
          tenantSlug: 'salon-melati',
          amountIdr: 85000,
        };
        this.push(row);
      },
    });

    let headerEmitted = false;
    const toCsv = new Transform({
      writableObjectMode: true,
      transform(row: BookingCsvRow, _enc, cb) {
        const prefix = headerEmitted ? '' : 'id,tenantSlug,amountIdr\n';
        headerEmitted = true;
        cb(null, `${prefix}${row.id},${row.tenantSlug},${row.amountIdr}\n`);
      },
    });

    let bytesWritten = 0;
    const sink = new Writable({
      highWaterMark: 64,
      write(chunk: Buffer, _enc, cb) {
        bytesWritten += chunk.byteLength;
        cb();
      },
    });

    await pipeline(source, toCsv, sink);
    return { totalRows: generated, bytesWritten };
  }
```

Tiga detail arsitektural penting pada potongan di atas:

1. **`source` memakai `objectMode: true` dengan `highWaterMark: 16`.** Method `read()` dipanggil secara pull-based oleh mesin stream hanya ketika konsumen sanggup menampung lebih banyak item. Ketika `generated >= rowCount`, pemanggilan `this.push(null)` menandakan EOF (end of file) secara bersih sehingga `toCsv` dan `sink` menyelesaikan flush terakhirnya.
2. **`toCsv` hanya mengaktifkan `writableObjectMode: true`, bukan `objectMode: true` penuh.** Artinya sisi masuknya menerima object `BookingCsvRow`, sedangkan sisi keluarnya sudah berupa byte UTF-8 (string CSV yang otomatis di-encode ke `Buffer`). Header CSV ditulis tepat sekali melalui flag `headerEmitted`.
3. **`sink` sengaja diberi `highWaterMark: 64` byte yang kecil** agar efek buffering dan sinyal balik mudah diamati saat eksperimen. Di sini `sink` mensimulasikan konsumen offline dengan sekadar menjumlahkan `chunk.byteLength`; pada aplikasi AntreRapi live, `source` diganti dengan cursor PostgreSQL (atau `Readable.from(asyncGenerator)`) dan `sink` diganti dengan HTTP `Response` Express/Fastify atau stream multipart upload ke SeaweedFS.

### Langkah 3 · Membatasi cache in-memory dengan BoundedTenantCache

Pada file yang sama, `putBoundedCache` dan `getBoundedCacheSnapshot` menunjukkan pola pembatasan kapasitas menggunakan jaminan urutan insersi pada `Map` JavaScript:

```typescript
// File: src/node-internals.service.ts
  putBoundedCache(key: string, value: string): { size: number } {
    if (this.boundedCache.has(key)) {
      this.boundedCache.delete(key);
    } else if (this.boundedCache.size >= this.maxCacheEntries) {
      const oldestKey = this.boundedCache.keys().next().value;
      if (oldestKey !== undefined) {
        this.boundedCache.delete(oldestKey);
      }
    }
    this.boundedCache.set(key, value);
    return { size: this.boundedCache.size };
  }

  getBoundedCacheSnapshot(): string[] {
    return Array.from(this.boundedCache.keys());
  }
```

Karena spesifikasi ECMAScript menjamin `Map` mengiterasi key sesuai urutan penyisipan, `this.boundedCache.keys().next().value` selalu menunjuk ke entri yang paling lama tidak diperbarui secara tulis. Jika sebuah `key` yang sudah ada ditulis ulang, ia dihapus dulu lalu dimasukkan lagi agar pindah ke posisi paling belakang. Ketika entri keempat (`k4`) dimasukkan pada batas `maxCacheEntries = 3`, entri tertua (`k1`) otomatis terhapus sehingga snapshot akhir menjadi `['k2', 'k3', 'k4']`. Seperti dibahas di bagian Konsep, implementasi ini masih berupa FIFO-on-write karena belum menyertakan method pembacaan `get()` yang menyegarkan posisi key ke belakang agar menjadi LRU penuh.

### Langkah 4 · Menambahkan pembacaan diagnostik event loop dan RSS

Bagian terakhir dari `NodeInternalsService` mengambil sampel memori proses dan kerangka histogram `monitorEventLoopDelay`:

```typescript
// File: src/node-internals.service.ts
  sampleDiagnostics(): { rssBytes: number; eventLoopMeanMs: number } {
    const histogram = monitorEventLoopDelay({ resolution: 10 });
    histogram.enable();
    histogram.disable();
    return {
      rssBytes: process.memoryUsage().rss,
      eventLoopMeanMs: Number((histogram.mean / 1_000_000).toFixed(3)),
    };
  }
}
```

Perhatikan satu catatan kejujuran teknis mengenai kode minimal di atas: karena `histogram.enable()` langsung diikuti `histogram.disable()` di dalam satu eksekusi sinkron tanpa menunggu iterasi event loop, tidak ada sampel delay yang sempat direkam. Pada pengujian langsung dengan Node.js `v26.13.0`, `histogram.mean` bernilai `NaN` sehingga JSON respons HTTP menampilkan `eventLoopMeanMs: null` (dan `rssBytes` bernilai angka byte RSS aktual). Untuk telemetri production yang valid, Anda memindahkan pembuatan dan `enable()` histogram ke hook `OnModuleInit` serta membersihkannya di `OnModuleDestroy`—lihat perbaikan lengkapnya pada bagian **Kesalahan umum #5**.

### Langkah 5 · Menghubungkan service ke InternalsController dan AppModule

Controller mengekspos dua endpoint `GET` dengan pembatasan input `rows` agar caller tidak dapat meminta iterasi tanpa batas:

```typescript
// File: src/internals.controller.ts
import { Controller, Get, Query } from '@nestjs/common';
import { NodeInternalsService } from './node-internals.service.js';

@Controller('internals')
export class InternalsController {
  constructor(private readonly service: NodeInternalsService) {}

  @Get('export-csv')
  exportCsv(@Query('rows') rows = '100') {
    const count = Math.max(1, Math.min(100_000, Number.parseInt(rows, 10) || 100));
    return this.service.streamCsvWithBackpressure(count);
  }

  @Get('diagnostics')
  diagnostics() {
    return this.service.sampleDiagnostics();
  }
}
```

Wiring module dan entrypoint bootstrap tetap standar NestJS 12 ESM:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { InternalsController } from './internals.controller.js';
import { NodeInternalsService } from './node-internals.service.js';

@Module({
  controllers: [InternalsController],
  providers: [NodeInternalsService],
  exports: [NodeInternalsService],
})
export class AppModule {}
```

```typescript
// File: src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  await app.listen(process.env.PORT ? Number(process.env.PORT) : 3000);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  void bootstrap();
}
```

Perlu dicatat bahwa di `internals.controller.ts`, baris `Math.max(1, Math.min(100_000, Number.parseInt(rows, 10) || 100))` mengembalikan nilai fallback `100` apabila `rows` bernilai `0` atau non-numerik. Pada API publik production, sebaiknya parameter query divalidasi dengan skema Zod agar input tidak valid langsung menghasilkan `400 Bad Request` sesuai RFC 9457, alih-alih diam-diam memakai nilai default.

### Langkah 6 · Memverifikasi perilaku dengan Vitest dan Supertest

File `kode/antrerapi-internals/test/node-internals.spec.ts` menginisialisasi aplikasi NestJS penuh menggunakan `@nestjs/testing` dan menguji kedua endpoint serta batas kapasitas cache:

```typescript
// File: test/node-internals.spec.ts
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { NodeInternalsService } from '../src/node-internals.service.js';

describe('InternalsController & Node.js Internals (Modul 51)', () => {
  let app: INestApplication;
  let service: NodeInternalsService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    service = moduleRef.get(NodeInternalsService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('mengalirkan ekspor CSV dengan backpressure via pipeline dan mengembalikan diagnostics', async () => {
    const res = await request(app.getHttpServer()).get('/internals/export-csv?rows=250');
    expect(res.status).toBe(200);
    expect(res.body.totalRows).toBe(250);
    expect(res.body.bytesWritten).toBeGreaterThan(2500);

    const diag = await request(app.getHttpServer()).get('/internals/diagnostics');
    expect(diag.status).toBe(200);
    expect(diag.body.rssBytes).toBeGreaterThan(0);
  });

  it('menjaga ukuran BoundedTenantCache agar tidak terjadi memory leak', () => {
    service.putBoundedCache('k1', 'v1');
    service.putBoundedCache('k2', 'v2');
    service.putBoundedCache('k3', 'v3');
    service.putBoundedCache('k4', 'v4');
    expect(service.getBoundedCacheSnapshot()).toEqual(['k2', 'k3', 'k4']);
  });
});
```

Perhatikan juga bahwa test di atas memverifikasi `diag.body.rssBytes > 0`, namun sengaja belum menguji nilai `eventLoopMeanMs` karena perilaku sinkron `enable()`/`disable()` pada contoh minimal tadi. Saat Anda meningkatkan `sampleDiagnostics()` di latihan atau capstone menjadi histogram berumur panjang, tambahkan assertion bahwa `eventLoopMeanMs` berupa angka valid (`>= 0`).

### Menjalankan dan menguji

Jalankan script verifikasi lengkap modul dari folder `03-nestjs/bagian-7-topik-khusus/51-nodejs-internals/` di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Script ini menjalankan `pnpm install --frozen-lockfile`, `pnpm run build`, `pnpm run typecheck`, dan `pnpm test`. Hasil yang diharapkan (diuji pada Node.js `v26.13.0`):

```text
> antrerapi-internals@0.1.0 build ...\kode\antrerapi-internals
> tsc -p tsconfig.build.json

> antrerapi-internals@0.1.0 typecheck ...\kode\antrerapi-internals
> tsc --noEmit

> antrerapi-internals@0.1.0 test ...\kode\antrerapi-internals
> vitest run

 ✓ test/node-internals.spec.ts (2 tests) 312ms

 Test Files  1 passed (1)
      Tests  2 passed (2)

LULUS antrerapi-internals
```

Untuk menjalankan empat file test solusi latihan menggunakan test runner bawaan Node.js (`node:test`) yang mendukung TypeScript langsung di Node.js 26:

```powershell
node --test .\solusi\latihan-1\event-loop-order.test.ts
node --test .\solusi\latihan-2\csv-stream-backpressure.test.ts
node --test .\solusi\latihan-3\bounded-cache-leak.test.ts
node --test .\solusi\latihan-4\buffer-utf8-slicing.test.ts
```

Hasil yang diharapkan:

```text
✔ menjalankan nextTick dan Promise microtask sebelum fase check/timer berikutnya
ℹ pass 1

✔ mengalirkan 500 baris lewat pipeline tanpa menumpuk seluruh string di memori
ℹ pass 1

✔ mengeluarkan entri terlama saat melewati kapasitas maksimum
ℹ pass 1

✔ menghindari karakter rusak saat memotong karakter multi-byte antar chunk
ℹ pass 1
```

## Konvensi & best practice production

Ketika memindahkan teknik internals ini dari contoh lokal ke sistem production **AntreRapi**, tim backend NestJS menerapkan seperangkat konvensi ketat agar stabilitas memori dan latensi terjaga di bawah trafik nyata:

- **Gunakan `stream/promises` `pipeline()` bersama `AbortSignal`:** saat mengalirkan ekspor CSV langsung ke HTTP `Response` Express atau Fastify, buat `AbortController` dan panggil `controller.abort()` saat event `res.on('close', ...)` terpanggil sebelum `res.writableEnded`. Langkah ini segera memutus cursor PostgreSQL sehingga database tidak membuang I/O untuk client yang sudah menutup browser.
- **Berlakukan batas kapasitas, TTL, dan isolasi tenant pada setiap struktur in-memory:** setiap cache lokal harus memiliki batas jumlah entri dan kebijakan eviction (LRU/TTL), serta key wajib berawalan `t:{tenantId}:`. Untuk cache yang harus konsisten lintas beberapa replika Cloud Run atau pod Kubernetes, simpan di Redis—bukan di memori proses.
- **Pisahkan beban CPU-bound dan tugas berat thread pool:** jangan menjalankan kompresi sinkron (`zlib.gzipSync`), pembacaan file sinkron (`fs.readFileSync`), atau regex rentan ReDoS di controller HTTP. Pindahkan pekerjaan CPU-bound berat ke `worker_threads` atau antrean worker BullMQ terpisah.
- **Pantau event loop lag secara kontinu via OpenTelemetry atau Prometheus:** daftarkan satu instance `monitorEventLoopDelay({ resolution: 20 })` di lifecycle `OnModuleInit` / `OnModuleDestroy`, ambil metrik `percentile(50)`, `percentile(99)`, dan `max` setiap interval scrap (mis. 15–30 detik), lalu panggil `histogram.reset()` agar metrik merefleksikan jendela waktu terbaru dan bukan rata-rata sejak proses pertama kali hidup.
- **Ambil heap snapshot dengan hati-hati di container:** `v8.writeHeapSnapshot()` membekukan thread utama sementara dan dapat menggandakan penggunaan memori selama penulisan file snapshot ke disk. Jangan pernah memicu heap snapshot lewat endpoint publik tanpa autentikasi khusus operator, dan siapkan ruang memori sementara sebelum mengambil snapshot di lingkungan staging atau satu pod terisolasi.
- **Uji regresi memori di pipeline atau staging:** jalankan uji beban ekspor 100.000 baris berulang kali sambil merekam `process.memoryUsage().rss` dan `heapUsed`. Untuk layanan seperti AntreRapi M5, RSS harus tetap berada di bawah 256 MB selama ekspor berlangsung dan kembali ke kisaran baseline setelah selesai.
- **Atur `UV_THREADPOOL_SIZE` berdasarkan pengukuran nyata:** jangan memodifikasinya di dalam file helper setelah request pertama masuk. Ukur dulu apakah latensi berasal dari event loop lag (`monitorEventLoopDelay`) atau kejenuhan thread pool (lonjakan waktu `fs`/`dns.lookup`/`scrypt` ketika event loop lag tetap rendah).

> [!IMPORTANT]
> **Di production:** Selalu gunakan `stream/promises` `pipeline()` alih-alih `.pipe()` berantai manual agar error pada salah satu stream otomatis menutup seluruh stream dan mencegah file descriptor bocor.

> [!CAUTION]
> **Keamanan:** Jangan gunakan `Buffer.allocUnsafe()` untuk payload yang langsung dikirim ke client tanpa menimpa seluruh byte-nya, karena alokasi tersebut dapat membocorkan sisa data memori dari request tenant lain (termasuk token atau data pribadi pelanggan). Demikian pula, file `.heapsnapshot` memuat string dan object mentah di memori proses—perlakukan sebagai artefak sensitif yang tidak boleh di-commit atau disimpan di bucket publik.

## Kesalahan umum (anti-pattern)

Berikut lima kesalahan nyata yang paling sering terjadi saat membangun fitur ekspor data, caching, pemrosesan buffer, dan diagnostik di NestJS. Potongan kode di bawah bersifat ilustrasi (pseudo-code konseptual, bukan file di `kode/`) untuk menonjolkan kontras antara implementasi bermasalah dan perbaikannya.

### 1. Mengumpulkan seluruh baris ekspor ke memori sebelum mengirim response

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
@Get('export-csv')
async exportAll(@Res() res: Response) {
  const rows = await this.bookingRepo.findAllForTenant(); // mis. 100.000+ baris
  const csv = [
    'id,tenantSlug,amountIdr',
    ...rows.map((r) => `${r.id},${r.tenantSlug},${r.amountIdr}`),
  ].join('\n');
  res.type('text/csv').send(csv);
}
```

Akibatnya: seluruh 100.000 baris berada sekaligus di memori dalam tiga bentuk berbeda (array object Prisma/DB, array string hasil `.map()`, dan satu string CSV utuh plus `Buffer` hasil encoding HTTP). Jika beberapa owner mengekspor secara bersamaan, pemakaian memori melonjak melewati limit container dan memicu OOM kill yang mematikan semua tenant di instance yang sama.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
@Get('export-csv')
async exportStream(@Res() res: Response) {
  const abortController = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) abortController.abort();
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="bookings.csv"');

  const source = Readable.from(this.bookingRepo.streamRows(), { objectMode: true });
  const toCsv = new Transform({
    writableObjectMode: true,
    transform(row, _enc, cb) {
      cb(null, `${row.id},${row.tenantSlug},${row.amountIdr}\n`);
    },
  });

  await pipeline(source, toCsv, res, { signal: abortController.signal });
}
```

### 2. Merangkai `.pipe()` manual tanpa propagasi error dan teardown

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
source.pipe(toCsv).pipe(res);
```

Akibatnya: jika `source` gagal membaca dari database di baris ke-40.000 atau `res` ditutup mendadak oleh client di tengah pengunduhan, `.pipe()` tidak meneruskan error dan tidak otomatis menghancurkan `source` maupun `toCsv`. Koneksi cursor database dan file descriptor tetap menggantung, atau aplikasi crash karena `Unhandled 'error' event`.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
await pipeline(source, toCsv, res, { signal: abortController.signal });
```

### 3. Menyimpan cache per tenant di `Map` global tanpa batas ukuran

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
const tenantReportCache = new Map<string, string>();

@Injectable()
export class ReportService {
  cacheReport(tenantId: string, queryHash: string, csv: string) {
    tenantReportCache.set(`${tenantId}:${queryHash}`, csv);
  }
}
```

Akibatnya: setiap kombinasi parameter tanggal atau filter baru menambahkan satu entri baru ke `Map` yang tidak pernah dihapus selama proses hidup. Dalam beberapa jam atau hari, `heapUsed` naik tanpa pernah turun saat GC berjalan hingga proses mati. Selain itu, menyimpan laporan tanpa skoping dan cleanup melanggar prinsip minimisasi retensi data.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
@Injectable()
export class BoundedReportCache {
  private readonly cache = new Map<string, string>();
  constructor(private readonly maxEntries = 200) {}

  get(key: string): string | undefined {
    const value = this.cache.get(key);
    if (value === undefined) return undefined;
    // Pindahkan ke belakang agar menjadi LRU sejati
    this.cache.delete(key);
    this.cache.set(key, value);
    return value;
  }

  set(key: string, value: string): void {
    if (this.cache.has(key)) this.cache.delete(key);
    else if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, value);
  }
}
```

> [!WARNING]
> **Jebakan:** Menyimpan cache per tenant di `new Map()` modul global tanpa mekanisme LRU atau batas kapasitas akan terus memakan heap hingga proses Node.js crash dengan `ERR_OUT_OF_MEMORY`.

### 4. Memanggil `.toString('utf8')` langsung pada setiap chunk `Buffer`

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
let text = '';
for await (const chunk of byteStream) {
  text += chunk.toString('utf8');
}
```

Akibatnya: jika batas chunk jaringan atau file kebetulan jatuh di tengah urutan 3 byte milik karakter `€` atau 4 byte emoji di nama pelanggan/catatan booking, `.toString('utf8')` mengganti byte yang terpotong menjadi karakter rusak `�` (`U+FFFD`, mojibake) tanpa melempar error apa pun. Bug seperti ini sering lolos uji lokal dengan data ASCII sederhana lalu muncul saat data produksi mengandung karakter Unicode.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
import { StringDecoder } from 'node:string_decoder';

const decoder = new StringDecoder('utf8');
let text = '';
for await (const chunk of byteStream) {
  text += decoder.write(chunk);
}
text += decoder.end();
```

### 5. Mengaktifkan dan mematikan `monitorEventLoopDelay()` secara sinkron di dalam handler request

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
sampleDiagnostics() {
  const histogram = monitorEventLoopDelay({ resolution: 10 });
  histogram.enable();
  histogram.disable();
  return {
    rssBytes: process.memoryUsage().rss,
    eventLoopMeanMs: Number((histogram.mean / 1_000_000).toFixed(3)), // NaN -> null di JSON!
  };
}
```

Akibatnya: karena tidak ada putaran event loop yang sempat lewat di antara `enable()` dan `disable()`, histogram memiliki nol sampel (`count === 0`), nilai `mean` menjadi `NaN`, dan JSON yang dikirim ke dashboard observability berubah menjadi `null`—membuat alert lag event loop tidak pernah terpicu saat server sebenarnya macet.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
@Injectable()
export class EventLoopMonitorService implements OnModuleInit, OnModuleDestroy {
  private readonly histogram = monitorEventLoopDelay({ resolution: 20 });

  onModuleInit() {
    this.histogram.enable();
  }

  onModuleDestroy() {
    this.histogram.disable();
  }

  snapshotAndReset() {
    const meanMs = Number.isNaN(this.histogram.mean)
      ? 0
      : Number((this.histogram.mean / 1_000_000).toFixed(3));
    const p99Ms = Number((this.histogram.percentile(99) / 1_000_000).toFixed(3));
    this.histogram.reset();
    return {
      rssBytes: process.memoryUsage().rss,
      eventLoopMeanMs: meanMs,
      eventLoopP99Ms: p99Ms,
    };
  }
}
```

## Di dunia nyata

Pada arsitektur SaaS multi-tenant seperti **AntreRapi (PT Antre Rapi Nusantara)**, masalah Node.js internals jarang muncul saat demo satu tenant dengan 20 baris data seed. Masalah tersebut baru mencuat ketika puluhan atau ratusan usaha aktif bersamaan dengan karakteristik trafik yang timpang (noisy neighbor): satu jaringan klinik kecantikan besar memiliki ratusan ribu riwayat transaksi, sementara mayoritas salon kecil hanya memiliki beberapa ratus transaksi.

Beberapa skenario nyata di sistem SaaS reservasi dan bagaimana tim backend mengatasinya:

| Gejala di production | Akar masalah internals | Alat diagnostik & solusi |
|---|---|---|
| Container API restart dengan exit code `137` saat laporan akhir bulan | Ekspor CSV di-buffer penuh di memori tanpa stream/backpressure | Gunakan `Readable` cursor + `Transform` + `pipeline()` ke HTTP `res` atau SeaweedFS; pantau `rss` dan `external` |
| Latency `GET /v1/availability` melonjak dan `/health/live` timeout meski query DB cepat | Thread utama terblokir oleh JSON raksasa, regex mahal, atau loop sinkron | Pantau `monitorEventLoopDelay()` p99; rekam CPU profile (`--cpu-prof`) dan pecah/pindahkan beban CPU |
| Timeout mendadak pada `dns.lookup()`, `fs`, atau `scrypt` sementara event loop lag < 5 ms | Thread pool libuv (default 4 thread) jenuh | Isolasi hashing berat, batasi konkurensi job kompresi, dan evaluasi `UV_THREADPOOL_SIZE` |
| RSS naik stabil 30 MB per jam hingga pod di-evict Kubernetes | Unbounded `Map` per tenant atau listener Socket.IO/EventEmitter bocor | Ambil 3 heap snapshot (`v8.writeHeapSnapshot()`), cari retainer dominan, pasang bounded LRU atau pindah ke Redis |
| Karakter simbol atau emoji di laporan CSV berubah menjadi `�` | Chunk `Buffer` di-decode langsung dengan `chunk.toString('utf8')` | Selalu gunakan `StringDecoder('utf8')` dan panggil `decoder.end()` di akhir stream |

Pada deployment GCP Cloud Run di AntreRapi M4–M5, footprint container API idle dijaga di bawah 200 MB RSS agar biaya tetap hemat dan cold start tetap cepat. Ketika permintaan ekspor data pelanggan (BR-36, UU PDP) atau ekspor laporan keuangan tenant mencapai 100.000 baris, penggunaan streaming ber-backpressure membuat aplikasi tidak perlu menaikkan ukuran RAM container semata-mata untuk menampung puncak lonjakan sementara. Selain itu, dengan memisahkan proses API HTTP dari proses worker BullMQ, pekerjaan berat seperti pembuatan bundel arsip terkompresi dan pengiriman pengingat massal tidak pernah berebut event loop maupun thread pool libuv dengan pengunjung widget yang sedang memesan slot.

## Latihan

Kerjakan keempat latihan berjenjang berikut tanpa melihat folder `solusi/`. Jalankan masing-masing test dengan `node --test` (perhatikan bahwa `solusi/latihan-N/` sudah menyediakan file test rujukan dan README singkat):

1. **[Dasar] Event Loop Order (`solusi/latihan-1`)**
   Tulis test yang membuktikan urutan eksekusi kode sinkron, `process.nextTick()`, `Promise.resolve().then(...)`, dan `setImmediate()` ketika semuanya dijadwalkan di dalam satu callback `setTimeout(..., 0)`. Bandingkan hasilnya dengan [solusi/latihan-1](solusi/latihan-1/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-1\event-loop-order.test.ts` lulus dan memverifikasi urutan persis `['sync', 'nextTick', 'promise', 'immediate']`.

2. **[Menengah] CSV Stream Backpressure (`solusi/latihan-2`)**
   Bangun pipeline `Readable` (`objectMode: true`) → `Transform` (`writableObjectMode: true`) → `Writable` menggunakan `stream/promises` `pipeline()` yang mengalirkan 500 baris data booking (`{ id, amount }`) tanpa mengumpulkan seluruh output string ke satu variabel di memori. Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-2\csv-stream-backpressure.test.ts` lulus dan menghitung tepat `500` baris di stream `Writable`.

3. **[Menengah] Bounded Cache Leak Guard (`solusi/latihan-3`)**
   Implementasikan class `BoundedLruCache` dengan kapasitas maksimum yang menolak pertumbuhan tanpa batas dengan menghapus entri tertua saat kapasitas terlampaui. Untuk latihan tambahan, kembangkan method `get(k)` yang ikut memperbarui urutan entri sehingga berperilaku LRU sejati (bukan sekadar FIFO-on-write). Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-3\bounded-cache-leak.test.ts` lulus dengan hasil key `['b', 'c']` setelah penyisipan `a`, `b`, `c` pada kapasitas `2`.

4. **[Tantangan] Buffer UTF-8 Slicing (`solusi/latihan-4`)**
   Ambil string `AntreRapi €100`, ubah ke `Buffer` UTF-8, lalu potong secara sengaja di tengah urutan 3 byte simbol `€` (tepat setelah byte pertama `0xE2`). Dekode kedua chunk tersebut memakai `StringDecoder('utf8')` dan panggil `decoder.end()` agar tidak muncul karakter rusak. Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md).
   - *Kriteria selesai:* `node --test .\solusi\latihan-4\buffer-utf8-slicing.test.ts` lulus dan menghasilkan teks utuh `'AntreRapi €100'`.

## Ringkasan

- Event loop Node.js melewati fase `timers` → `pending callbacks` → `poll` → `check` (`setImmediate`) → `close callbacks`, sementara antrean microtask (`process.nextTick`, lalu `Promise`) selalu dikuras habis di sela setiap transisi.
- Operasi socket jaringan ditangani OS kernel secara non-blocking, sedangkan `fs`, `dns.lookup()`, `crypto.scrypt`/`pbkdf2`, dan `zlib` berbagi thread pool libuv (default 4 thread, diatur lewat `UV_THREADPOOL_SIZE`); tugas CPU-bound murni sebaiknya dipindah ke `worker_threads` atau proses worker terpisah.
- Stream dengan `highWaterMark` (default Node.js `v26.13.0`: `16384` byte untuk byte mode dan `16` object untuk object mode) mencegah produsen cepat membanjiri memori konsumen lewat mekanisme backpressure.
- Selalu rangkai stream memakai `stream/promises` `pipeline()` (disertai `AbortSignal` pada endpoint HTTP), bukan `.pipe()` manual, agar propagasi error dan penutupan resource terjadi otomatis.
- Gunakan `Buffer.alloc()` untuk keamanan alokasi memori baru, `Buffer.byteLength()` untuk mengukur panjang byte UTF-8, dan `StringDecoder` saat mendekode chunk biner teks multi-byte.
- Hindari cache `Map`/`Set` in-memory tanpa batas kapasitas; bedakan eviction FIFO-on-write dari LRU sejati, dan gunakan Redis saat state perlu dibagi lintas replika.
- Pantau event loop lag secara kontinu menggunakan satu instance `monitorEventLoopDelay()` berumur panjang (`OnModuleInit` / `OnModuleDestroy`), dan investigasi memory leak melalui perbandingan tiga heap snapshot (`v8.writeHeapSnapshot()`).

## Referensi resmi

- [The Node.js Event Loop, Timers, and process.nextTick() — Node.js Guides](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [Don't Block the Event Loop (or the Worker Pool) — Node.js Guides](https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop)
- [Backpressuring in Streams — Node.js Guides](https://nodejs.org/en/learn/modules/backpressuring-in-streams)
- [Stream API (`node:stream` & `node:stream/promises`) — Node.js Documentation](https://nodejs.org/api/stream.html)
- [Buffer API (`node:buffer`) — Node.js Documentation](https://nodejs.org/api/buffer.html)
- [String Decoder API (`node:string_decoder`) — Node.js Documentation](https://nodejs.org/api/string_decoder.html)
- [Performance measurement APIs (`node:perf_hooks`, `monitorEventLoopDelay`) — Node.js Documentation](https://nodejs.org/api/perf_hooks.html)
- [V8 API (`node:v8`, `writeHeapSnapshot`) — Node.js Documentation](https://nodejs.org/api/v8.html)
- [Design Overview & Thread Pool — libuv Documentation](https://docs.libuv.org/en/v1.x/design.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking (M5)](../../capstone-saas-booking/README.md) untuk memenuhi kriteria penerimaan runtime dan memori:

- [ ] Ekspor booking CSV hingga 100.000 baris memakai stream (`Readable` → `Transform` → HTTP `res` / SeaweedFS) dengan `stream/promises` `pipeline()`, backpressure, dan pembatalan `AbortSignal` sehingga RSS proses tetap < 256 MB.
- [ ] Satu skenario memory leak yang sengaja ditanam berhasil diidentifikasi lewat perbandingan heap snapshot (`v8.writeHeapSnapshot()`) dan diperbaiki (mis. dengan `BoundedTenantCache` LRU atau cleanup listener).
- [ ] Pemantauan `monitorEventLoopDelay()` dipasang sebagai singleton pada lifecycle NestJS (`OnModuleInit` / `OnModuleDestroy`) sehingga nilai lag p99 dan mean valid (bukan `NaN`/`null`).

---

← [50 · Multi-tenancy lanjutan](../50-multi-tenancy-lanjutan/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [52 · Monorepo & shared library](../52-monorepo-dan-shared-library/README.md) →
