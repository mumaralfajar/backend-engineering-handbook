# Modul 41 · Performance & scalability

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±8 jam
>
> **Prasyarat:** Modul 24 & 30 (Performa query, caching)

Ketika aplikasi SaaS baru diluncurkan dengan puluhan pengguna aktif, hampir semua keputusan implementasi terasa cukup cepat. Namun begitu **AntreRapi (PT Antre Rapi Nusantara)** mulai melayani ratusan tenant salon, barbershop, dan klinik kecantikan yang masing-masing membuka halaman jadwal secara bersamaan pada akhir pekan, bottleneck yang sebelumnya tidak terlihat akan langsung menjatuhkan kualitas layanan. Endpoint `GET /v1/availability` yang tampak ringan di data uji lokal bisa melonjak dari 15 milidetik menjadi ribuan milidetik hanya karena satu loop pencocokan slot yang tumbuh secara kuadratik, antrean koneksi database yang kehabisan slot, atau cache di memori yang terus membengkak hingga container dimatikan oleh sistem operasi.

Modul ini membahas cara mengukur performa secara objektif, menemukan akar masalah pada runtime Node.js dan NestJS, serta merancang sistem yang mampu di-scale secara horizontal tanpa kebocoran memori maupun kelelahan koneksi database. Anda akan mempelajari mengapa metrik persentil (`p50`, `p95`, `p99`) jauh lebih jujur daripada rata-rata, bagaimana cara kerja [event loop](../../../05-lampiran/glosarium.md#event-loop) Node.js memengaruhi latensi seluruh pengguna, cara mengubah algoritma pencocokan slot dari `O(N * M)` menjadi `O(N + M)`, serta bagaimana membatasi memori dengan bounded LRU cache, [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling), dan [backpressure](../../../05-lampiran/glosarium.md#backpressure).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan [scalability](../../../05-lampiran/glosarium.md#scalability) vertikal dan horizontal serta merancang aplikasi NestJS yang [stateless](../../../05-lampiran/glosarium.md#stateless) agar siap di-deploy di belakang load balancer.
2. Menjalankan [load test](../../../05-lampiran/glosarium.md#load-test) dengan k6 pada endpoint kritis seperti `GET /v1/availability` dan `POST /v1/bookings`, lalu mengevaluasi metrik `p50`, `p95`, dan `p99` untuk mendeteksi tail latency.
3. Mendiagnosis bottleneck CPU pada main thread Node.js memakai `node --cpu-prof` atau Clinic.js, serta merefaktor pemindaian array bersarang `O(N * M)` menjadi lookup terindeks `O(N + M)` berbasis `Set` dan `Map`.
4. Mencegah [memory leak](../../../05-lampiran/glosarium.md#memory-leak) akibat cache tanpa batas menggunakan struktur bounded LRU cache yang mengevriksi entri terlama secara deterministik.
5. Merancang konfigurasi [connection pooling](../../../05-lampiran/glosarium.md#connection-pooling) PostgreSQL (Prisma dan PgBouncer) serta mekanisme [backpressure](../../../05-lampiran/glosarium.md#backpressure) pada antrean kerja agar sistem tetap stabil saat menghadapi lonjakan trafik.

## Konsep

### Masalah yang diselesaikan

Pada sistem multi-tenant seperti AntreRapi, beban trafik tidak pernah terdistribusi rata sepanjang hari. Mayoritas tenant mengalami lonjakan reservasi pada Jumat sore hingga Minggu pagi, atau saat sebuah klinik kecantikan membagikan tautan promo di media sosial. Dalam situasi tersebut, empat masalah klasik hampir selalu muncul secara berurutan di aplikasi backend Node.js.

Masalah pertama adalah **buta terhadap tail latency**. Tim sering merasa aman karena dashboard monitoring menampilkan rata-rata waktu respons 40 ms. Padahal rata-rata menyembunyikan pengalaman pengguna terburuk: jika 95% request selesai dalam 15 ms tetapi 5% sisanya macet selama 2.500 ms karena antrean event loop atau garbage collection pause, ratusan pelanggan yang sedang mencoba memesan slot promo akan mengalami timeout dan gagal melakukan checkout.

Masalah kedua adalah **kompleksitas algoritma tersembunyi di jalur panas (hot path)**. Mengambil daftar slot kosong harian dengan membandingkan setiap slot kerja terhadap daftar booking aktif terlihat sepele saat satu staf hanya punya lima booking. Namun ketika satu cabang besar memiliki ratusan slot dan ribuan catatan booking dalam rentang mingguan, nested loop `O(N * M)` langsung menyita CPU main thread Node.js. Karena Node.js mengeksekusi JavaScript pada satu thread utama, satu request yang menyita CPU selama 80 ms akan menunda seluruh request lain yang masuk ke pod yang sama.

Masalah ketiga adalah **kebocoran memori perlahan akibat cache in-memory yang tidak dibatasi**. Developer sering menambahkan `new Map()` di level service untuk menyimpan hasil komputasi jadwal agar tidak perlu menghitung ulang. Tanpa batas ukuran maksimum dan kebijakan eviksi, `Map` tersebut terus menampung key tenant baru setiap hari hingga penggunaan heap melewati batas container (`OOMKilled`), menyebabkan pod restart berulang kali tepat di jam sibuk.

Masalah keempat adalah **kelelahan koneksi database dan antrean tanpa rem**. Ketika trafik naik dan tim menambah jumlah pod NestJS dari 2 menjadi 10 pod, masing-masing pod membuka pool koneksi ke PostgreSQL. Jika setiap pod membuka 20 koneksi, total 200 koneksi langsung menghantam database dan menghabiskan memori PostgreSQL hanya untuk mengelola proses backend. Di sisi lain, jika antrean job atau request asinkron tidak memiliki batas kapasitas, memori server akan habis menampung ribuan tugas yang sebenarnya sudah terlambat untuk diproses.

### Scalability vertikal vs horizontal dan aplikasi stateless

Sebelum menyentuh optimasi kode, Anda perlu memahami dua arah penskalaan sistem: **vertical scaling** (scale-up) dan **horizontal scaling** (scale-out). Vertical scaling berarti memperbesar kapasitas satu mesin—menambah core CPU, memperbesar RAM, atau memakai disk NVMe yang lebih cepat. Pendekatan ini paling sederhana karena tidak menuntut perubahan arsitektur aplikasi, tetapi punya batas fisik dan batas biaya yang tajam. Selain itu, satu proses Node.js pada dasarnya hanya memanfaatkan satu core CPU untuk eksekusi JavaScript di event loop utamanya, sehingga menaikkan mesin dari 4 core menjadi 32 core tidak otomatis mempercepat satu instance NestJS tanpa menjalankan banyak worker proses.

Horizontal scaling berarti menambah jumlah instance (pod atau container) aplikasi yang berjalan paralel di belakang load balancer seperti NGINX, Envoy, atau Google Cloud Load Balancer. Pendekatan ini memberikan ketahanan terhadap kegagalan satu node sekaligus kapasitas throughput yang jauh lebih elastis saat trafik AntreRapi melonjak. Namun horizontal scaling memiliki satu syarat mutlak: aplikasi harus **stateless**.

Sebuah instance NestJS disebut stateless apabila tidak menyimpan state sesi, status autentikasi, atau data transaksi yang wajib diketahui oleh request berikutnya di dalam memori lokalnya sendiri. Bayangkan jika AntreRapi menyimpan sesi login admin salon atau daftar antrean booking sementara hanya di variabel memori pod A. Ketika load balancer mengarahkan request berikutnya dari admin tersebut ke pod B, pod B tidak mengenal sesi itu dan menolak request dengan `401 Unauthorized` atau memproses data yang tidak konsisten.

| Aspek | Vertical Scaling (Scale-Up) | Horizontal Scaling (Scale-Out) |
|---|---|---|
| Mekanisme | Menambah CPU/RAM pada satu server | Menambah jumlah instance di belakang load balancer |
| Syarat arsitektur | Tidak wajib stateless | Wajib stateless; state dipindah ke PostgreSQL atau Redis |
| Batas pertumbuhan | Terbatas kapasitas hardware maksimum | Elastis hingga puluhan atau ratusan instance |
| Ketersediaan (HA) | Single point of failure jika server mati | Tahan kegagalan satu instance karena trafik dialihkan |
| Dampak ke database | Jumlah koneksi cenderung tetap kecil | Risiko ledakan koneksi jika tanpa PgBouncer |

Karena itu, di arsitektur horizontal, semua state bersama disimpan di komponen eksternal yang terpusat atau terdistribusi: sesi atau rate limit di Redis, data transaksional di PostgreSQL, dan pesan asinkron di message broker seperti NATS atau BullMQ. Cache lokal di memori pod hanya boleh dipakai untuk data yang sifatnya sementara, boleh hilang saat pod restart, atau memiliki TTL singkat serta batas ukuran ketat.

### Tail latency (p50, p95, p99) dan load testing dengan k6

Mengukur performa API tidak cukup dengan membuka endpoint sekali di browser atau melihat angka rata-rata (mean) di log. Rata-rata sangat mudah terdistorsi oleh mayoritas request ringan atau justru menyembunyikan lonjakan ekstrem yang hanya dialami sebagian kecil pengguna. Di sistem production, engineer menggunakan **persentil latency** untuk melihat bentuk distribusi waktu respons secara utuh.

Persentil ke-$P$ (misalnya `p50`, `p95`, `p99`) berarti $P$ persen dari seluruh request selesai dalam waktu kurang dari atau sama dengan nilai tersebut. Metrik `p50` (median) menggambarkan pengalaman pengguna tipikal: separuh request lebih cepat dari angka ini, separuh lagi lebih lambat. Metrik `p95` berarti 95% request lebih cepat dari batas tersebut, dan 5% request paling lambat berada di atasnya. Metrik `p99` menangkap 1% request paling lambat—sering disebut **tail latency**.

Mengapa `p95` dan `p99` krusial di SaaS seperti AntreRapi? Jika endpoint `GET /v1/availability` melayani 10.000 request dalam satu jam, `p99` sebesar 1.800 ms berarti ada 100 calon pelanggan yang harus menunggu hampir dua detik hanya untuk melihat jam kosong. Pada halaman booking yang memanggil beberapa endpoint sekaligus (jadwal staf, daftar layanan, estimasi harga), peluang satu halaman terkena tail latency jauh lebih besar daripada 1%.

Di proyek `kode/antrerapi-perf`, kita mengimplementasikan fungsi kalkulasi persentil secara eksplisit pada `PerfService.computePercentile` agar mekanisme perhitungannya transparan sebelum Anda membacanya dari laporan alat load test:

```typescript
// File: src/perf.service.ts
  computePercentile(samplesMs: number[], percentile: number): number {
    if (samplesMs.length === 0) return 0;
    const sorted = [...samplesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil((percentile / 100) * sorted.length) - 1);
    return sorted[idx];
  }
```

Perhatikan bahwa array input disalin dulu (`[...samplesMs]`) sebelum diurutkan agar array asli milik pemanggil tidak ikut bermutasi. Indeks dihitung dengan `Math.ceil((percentile / 100) * sorted.length) - 1` dan dibatasi `Math.min(sorted.length - 1, ...)` untuk menjaga batas indeks saat array berukuran kecil. Pada 10 sampel `[10, 20, 30, 40, 50, 60, 70, 80, 90, 200]`, nilai `p50` jatuh pada elemen ke-5 (`50` ms), sedangkan `p95` langsung menyentuh `200` ms karena `Math.ceil(0.95 * 10) - 1 = 9`.

Untuk menghasilkan beban nyata di luar unit test, standar industri di ekosistem Node.js dan Kubernetes adalah **Grafana k6**. Dengan k6, Anda menulis skenario beban dalam JavaScript/TypeScript yang menyimulasikan Virtual Users (VU) melakukan request berulang ke `GET /v1/availability` dan `POST /v1/bookings`, lengkap dengan **thresholds** yang menggagalkan pipeline CI jika `http_req_duration` pada `p(95)` melewati target SLA (misalnya `p(95)<200` ms).

Alur kerja optimasi yang disiplin selalu berbentuk siklus tertutup: ukur baseline dengan k6 terlebih dahulu, temukan bottleneck dengan profiler, lakukan satu perubahan terukur, lalu jalankan ulang k6 untuk membuktikan `p95` dan `p99` benar-benar turun.

```mermaid
flowchart LR
    K6["k6 Load Test (50 VU)"] --> API["NestJS API"]
    API -->|"--cpu-prof / Clinic.js"| PROF["Temukan Loop O(N*M) Slot"]
    PROF --> OPT["Optimasi: Indexed Map O(N+M)"]
    OPT --> MET["p95 Turun Signifikan + Bounded LRU"]
```

### Event loop Node.js, profiling CPU, dan optimasi kompleksitas O(N * M) ke O(N + M)

Karakteristik terpenting Node.js dibanding runtime multi-thread tradisional seperti JVM atau .NET CLR adalah model eksekusinya: kode JavaScript/TypeScript Anda berjalan pada **satu thread utama** yang dikendalikan oleh [event loop](../../../05-lampiran/glosarium.md#event-loop), sementara operasi I/O jaringan atau file didelegasikan ke sistem operasi dan thread pool `libuv`. Model ini sangat efisien untuk beban I/O-bound seperti membaca PostgreSQL atau Redis secara bersamaan tanpa biaya context switching ribuan thread.

Namun model single-threaded event loop memiliki konsekuensi fatal bagi kode **CPU-bound**: selama main thread sibuk mengeksekusi fungsi JavaScript yang lambat—entah itu parsing JSON berukuran megabyte, regex dengan catastrophic backtracking, hashing password secara sinkron (`pbkdf2Sync`), atau loop pencocokan array bersarang—event loop tidak bisa mengambil callback request lain dari antrean. Akibatnya, **event loop lag** melonjak, dan request yang seharusnya hanya butuh 5 ms ikut tertahan di belakang komputasi request lain.

Untuk menemukan fungsi mana yang menyita waktu CPU saat load test berlangsung, Anda tidak boleh menebak-nebak. Node.js menyediakan profiler bawaan melalui flag `--cpu-prof` (yang menghasilkan file `.cpuprofile` untuk dibuka di Chrome DevTools Performance tab atau VS Code flame graph) serta ekosistem **Clinic.js** (`clinic doctor` untuk mendeteksi event loop delay/GC, dan `clinic flame` untuk memvisualisasikan hot function).

Ketika flame graph menunjukkan satu fungsi menghabiskan porsi lebar bar yang dominan, penyebab yang paling sering ditemui di logika bisnis seperti pencocokan jadwal AntreRapi adalah kompleksitas waktu **kuadratik** `O(N * M)`. Bayangkan fungsi `findAvailableNaive` di `PerfService` yang menerima daftar seluruh `slots` kerja (berukuran $N$) dan daftar `booked` yang sudah terisi (berukuran $M$):

```typescript
// File: src/perf.service.ts
  findAvailableNaive(slots: string[], booked: string[]): { available: string[]; ops: number } {
    let ops = 0;
    const available: string[] = [];
    for (const s of slots) {
      let taken = false;
      for (const b of booked) {
        ops += 1;
        if (s === b) {
          taken = true;
          break;
        }
      }
      if (!taken) available.push(s);
    }
    return { available, ops };
  }
```

Pada pendekatan naif di atas, untuk setiap slot `s`, kode memindai array `booked` dari awal hingga ketemu atau sampai habis. Jika terdapat 100 slot dan 50 booking, rata-rata operasi perbandingan mencapai ribuan kali; jika satu salon besar memiliki 2.000 slot dan 1.500 booking dalam seminggu, jumlah perbandingan meledak hingga jutaan iterasi per request.

Solusinya adalah mengubah struktur pencarian menjadi dua fase linear `O(N + M)` dengan membangun hash index (`Set` atau `Map`) terlebih dahulu sebelum melakukan iterasi slot:

```typescript
// File: src/perf.service.ts
  findAvailableIndexed(slots: string[], booked: string[]): { available: string[]; ops: number } {
    let ops = 0;
    const bookedSet = new Set<string>();
    for (const b of booked) {
      ops += 1;
      bookedSet.add(b);
    }
    const available: string[] = [];
    for (const s of slots) {
      ops += 1;
      if (!bookedSet.has(s)) available.push(s);
    }
    return { available, ops };
  }
```

Dengan `Set<string>`, memasukkan $M$ elemen ke dalam hash table memakan waktu $O(M)$ dan memeriksa `!bookedSet.has(s)` untuk setiap $N$ slot hanya memakan waktu rata-rata $O(1)$ per lookup, sehingga total kompleksitas turun menjadi $O(N + M)$. Pada uji 100 slot dan 50 booking di `test/perf.spec.ts`, pendekatan naif membutuhkan ribuan operasi sementara pendekatan terindeks hanya membutuhkan tepat `50 + 100 = 150` operasi dengan hasil array `available` yang identik. Trade-off-nya adalah penggunaan memori tambahan sementara sebesar $O(M)$ untuk menampung `Set`, yang jauh lebih kecil dan aman dibandingkan menyumbat CPU event loop.

### Memory leak dan bounded LRU cache

Setelah CPU tidak lagi terblokir, masalah skalabilitas berikutnya biasanya muncul dalam jangka panjang (beberapa jam atau beberapa hari setelah deployment): **memory leak**. Pada runtime V8 (mesin JavaScript di balik Node.js), garbage collector secara otomatis membebaskan object yang tidak lagi terjangkau dari root referensi. Kebocoran memori terjadi bukan karena V8 rusak, melainkan karena kode aplikasi secara tidak sengaja terus menyimpan referensi ke object yang sebenarnya sudah tidak dibutuhkan—paling sering berupa cache in-memory, array log global, atau event listener yang tidak pernah dilepas.

Jika Anda memakai `new Map<string, CachedSchedule>()` sebagai cache di dalam service NestJS tanpa batas jumlah entri, setiap tenant baru atau kombinasi tanggal baru yang diakses pengguna akan menambah entri ke `Map` tersebut selamanya. Ukuran V8 heap terus merangkak naik hingga menyentuh batas memori container di Docker/Kubernetes, lalu kernel Linux menghentikan proses secara paksa dengan status `OOMKilled` (Out Of Memory).

Untuk mencegah hal ini, cache di memori proses wajib bersifat **bounded** (memiliki kapasitas maksimal yang eksplisit) dengan kebijakan eviksi yang jelas, seperti **LRU (Least Recently Used)**. Pada kebijakan LRU, saat kapasitas cache penuh dan ada key baru yang masuk, entri yang paling lama tidak diakses akan dibuang terlebih dahulu agar entri yang masih aktif tetap bertahan.

Di JavaScript/TypeScript modern, struktur `Map` standar mempertahankan **insertion order** (urutan penyisipan). Sifat ini memungkinkan kita mengimplementasikan bounded LRU cache dengan kompleksitas `O(1)` tanpa struktur linked-list manual yang rumit: setiap kali sebuah key diakses atau diperbarui, kita menghapusnya lalu memasukkannya kembali agar posisinya pindah ke paling belakang; ketika ukuran `Map` sudah mencapai `maxCacheEntries`, key paling depan (`this.cache.keys().next().value`) adalah entri yang paling lama tidak dipakai dan siap dieviksi.

```typescript
// File: src/perf.service.ts
  putBoundedCache(key: string, value: string): number {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value!;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
    return this.cache.size;
  }
```

Perhatikan satu detail penting: jika aplikasi di-scale secara horizontal menjadi 5 pod, masing-masing pod memiliki bounded LRU cache-nya sendiri. Artinya, invalidasi cache lokal saat ada booking baru tidak otomatis membersihkan memori pod lain. Oleh karena itu, bounded cache lokal hanya cocok untuk data yang boleh sedikit basi (eventual consistency dengan TTL singkat beberapa detik) atau data read-heavy yang tidak sensitif terhadap konsistensi instan, sedangkan cache bersama lintas pod tetap harus ditempatkan di Redis.

### Connection pooling PostgreSQL dan backpressure antrean

Skalabilitas aplikasi NestJS sering kali tidak terhenti di kode TypeScript, melainkan di gerbang database PostgreSQL. Membuka koneksi TCP baru ke PostgreSQL sekaligus menyelesaikan handshake TLS dan autentikasi membutuhkan waktu puluhan milidetik serta mengalokasikan satu proses OS tersendiri di server PostgreSQL. Karena alasan itu, ORM seperti Prisma menggunakan **connection pool** untuk menyimpan sejumlah koneksi terbuka yang dipakai ulang oleh request secara bergantian.

Namun ukuran pool yang terlalu besar justru merusak performa. Jika sebuah server PostgreSQL memiliki 4 vCPU, menjalankan 200 query paralel sekaligus hanya menyebabkan perebutan CPU, context switching, dan antrean lock I/O yang memperburuk tail latency. Rumus praktis untuk menentukan total koneksi aktif ke PostgreSQL adalah menjaga agar jumlah total koneksi dari seluruh instance aplikasi tetap selaras dengan kapasitas core database (umumnya berkisar `2 × jumlah_core + jumlah_disk`, atau puluhan koneksi aktif total untuk database berukuran menengah).

Ketika arsitektur NestJS di-scale secara horizontal menjadi banyak pod atau fungsi serverless, setiap pod membuka pool koneksinya sendiri. Di sinilah **PgBouncer** berperan sebagai connection pooler eksternal di depan PostgreSQL. Dengan mode `transaction` pooling di PgBouncer, ratusan koneksi klien dari puluhan pod NestJS dapat dimultiplekskan ke dalam hanya 20–30 koneksi fisik ke PostgreSQL, karena satu koneksi database langsung dikembalikan ke pool begitu transaksi selesai tanpa menunggu koneksi TCP dari pod ditutup.

```mermaid
flowchart LR
    LB["Load Balancer"] --> P1["NestJS Pod 1 (Stateless)"]
    LB --> P2["NestJS Pod 2 (Stateless)"]
    LB --> P3["NestJS Pod 3 (Stateless)"]
    P1 -->|"Pool / Tx"| PGB["PgBouncer"]
    P2 -->|"Pool / Tx"| PGB
    P3 -->|"Pool / Tx"| PGB
    PGB -->|"Bounded Connections"| PG[("PostgreSQL")]
    P1 --> RD[("Redis / Queue")]
    P2 --> RD
    P3 --> RD
```

Di sisi aplikasi, ketika database atau layanan hilir melambat akibat lonjakan trafik, aplikasi membutuhkan **backpressure**. Tanpa backpressure, request baru terus masuk dan menumpuk di antrean memori internal atau menunggu koneksi pool tanpa batas waktu hingga RAM habis dan seluruh pod ikut mati serentak (cascading failure). Dengan backpressure, sistem menetapkan batas maksimal antrean kerja (`maxQueue`) dan batas waktu tunggu (`timeout`): saat antrean penuh, tugas atau request baru **ditolak cepat (fail-fast)** dengan status HTTP `429 Too Many Requests` atau `503 Service Unavailable` disertai header `Retry-After`. Menolak sebagian kecil beban berlebih secara terhormat jauh lebih baik daripada membiarkan seluruh sistem kolaps untuk semua pengguna.

## Praktik

Pada bagian praktik ini, kita membedah proyek `antrerapi-perf` yang berada di folder [`kode/`](kode/README.md). Proyek ini dirancang sebagai **simulasi laboratorium offline** di atas NestJS 12, TypeScript 7, dan Vitest 5 agar Anda dapat menguji logika perhitungan persentil, perbandingan kompleksitas lookup slot, serta bounded LRU cache secara deterministik di mesin lokal tanpa perlu menyalakan cluster k6, Redis, PgBouncer, atau PostgreSQL terpisah. Di lingkungan production yang sesungguhnya, mekanisme yang sama tetap berjalan dengan komponen infrastruktur terdistribusi: k6 sebagai generator beban eksternal, PostgreSQL di balik PgBouncer, serta Redis untuk cache lintas pod dan antrean BullMQ.

### Langkah 1 · Memeriksa konfigurasi proyek dan dependency ter-pin

Buka `kode/antrerapi-perf/package.json` untuk melihat daftar dependency dan script yang sudah di-pin versinya secara eksplisit. Penyeragaman versi seperti ini memastikan hasil benchmark dan perilaku compiler TypeScript konsisten di setiap mesin pengembang maupun pipeline CI.

Isi file `kode/antrerapi-perf/package.json`:

```json
{
  "name": "antrerapi-perf",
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

Perhatikan penggunaan `"type": "module"` dengan TypeScript 7 (`7.0.2`) dan `@nestjs/core` `12.6.3`. Seluruh import internal di file `.ts` memakai ekstensi `.js` agar kompatibel dengan resolusi modul ESM `nodenext` pada `tsconfig.json`.

### Langkah 2 · Membedah `PerfService` (persentil, lookup terindeks, dan bounded LRU)

Selanjutnya, buka `src/perf.service.ts`. Service ini menyatukan tiga komponen inti modul: kalkulator persentil untuk membaca distribusi latency, pembanding algoritma `findAvailableNaive` vs `findAvailableIndexed` lengkap dengan penghitung jumlah operasi (`ops`), serta cache `Map` berkapasitas terbatas (`maxCacheEntries = 3`) yang menerapkan eviksi LRU.

```typescript
// File: src/perf.service.ts
import { Injectable } from '@nestjs/common';

@Injectable()
export class PerfService {
  private readonly cache = new Map<string, string>();
  private readonly maxCacheEntries = 3;

  computePercentile(samplesMs: number[], percentile: number): number {
    if (samplesMs.length === 0) return 0;
    const sorted = [...samplesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil((percentile / 100) * sorted.length) - 1);
    return sorted[idx];
  }

  findAvailableNaive(slots: string[], booked: string[]): { available: string[]; ops: number } {
    let ops = 0;
    const available: string[] = [];
    for (const s of slots) {
      let taken = false;
      for (const b of booked) {
        ops += 1;
        if (s === b) {
          taken = true;
          break;
        }
      }
      if (!taken) available.push(s);
    }
    return { available, ops };
  }

  findAvailableIndexed(slots: string[], booked: string[]): { available: string[]; ops: number } {
    let ops = 0;
    const bookedSet = new Set<string>();
    for (const b of booked) {
      ops += 1;
      bookedSet.add(b);
    }
    const available: string[] = [];
    for (const s of slots) {
      ops += 1;
      if (!bookedSet.has(s)) available.push(s);
    }
    return { available, ops };
  }

  putBoundedCache(key: string, value: string): number {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value!;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
    return this.cache.size;
  }

  hasCacheKey(key: string): boolean {
    return this.cache.has(key);
  }
}
```

Perhatikan detail `putBoundedCache` saat key sudah ada (`this.cache.has(key)`): key lama dihapus lebih dulu sebelum disisipkan ulang. Langkah ini penting agar urutan key tersebut bergeser ke posisi paling baru di `Map`, sehingga tidak ikut terhapus oleh `this.cache.keys().next().value` pada eviksi berikutnya.

### Langkah 3 · Mengekspos endpoint di `PerfController` dan `AppModule`

Controller `PerfController` di `src/perf.controller.ts` mengekspos dua route di bawah prefix `v1/perf`: `GET /v1/perf/availability` yang memakai `findAvailableIndexed` untuk mengembalikan slot kosong, dan `POST /v1/perf/benchmark` yang menerima sampel waktu respons `samplesMs` lalu mengembalikan `p50`, `p95`, dan `p99`.

```typescript
// File: src/perf.controller.ts
import { Body, Controller, Get, Post } from '@nestjs/common';
import { PerfService } from './perf.service.js';

@Controller('v1/perf')
export class PerfController {
  private readonly perf: PerfService;

  constructor(perf: PerfService) {
    this.perf = perf;
  }

  @Get('availability')
  availability() {
    const slots = ['09:00', '10:00', '11:00', '13:00', '14:00'];
    const booked = ['10:00', '13:00'];
    return this.perf.findAvailableIndexed(slots, booked);
  }

  @Post('benchmark')
  benchmark(@Body() body: { samplesMs: number[] }) {
    return {
      p50: this.perf.computePercentile(body.samplesMs, 50),
      p95: this.perf.computePercentile(body.samplesMs, 95),
      p99: this.perf.computePercentile(body.samplesMs, 99),
    };
  }
}
```

Kedua class tersebut didaftarkan pada `AppModule` di `src/app.module.ts`:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { PerfController } from './perf.controller.js';
import { PerfService } from './perf.service.js';

@Module({
  controllers: [PerfController],
  providers: [PerfService],
})
export class AppModule {}
```

### Langkah 4 · Memverifikasi perilaku lewat test integrasi dan unit test

File `test/perf.spec.ts` menguji dua hal sekaligus. Test pertama menjalankan aplikasi NestJS penuh secara in-memory lewat `@nestjs/testing` dan `supertest` untuk memverifikasi respons HTTP `/v1/perf/availability` dan `/v1/perf/benchmark`. Test kedua menguji `PerfService` secara langsung untuk membuktikan bahwa hasil `findAvailableIndexed` sama persis dengan `findAvailableNaive` dengan jumlah operasi jauh lebih kecil, serta memastikan `putBoundedCache` mempertahankan ukuran maksimal `3` dengan mengevriksi `k1` saat `k4` masuk.

```typescript
// File: test/perf.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PerfService } from '../src/perf.service.js';

describe('Modul 41 · Performance, Indexing & Bounded Cache', () => {
  it('menghitung persentil p50/p95/p99 dan endpoint availability terindeks', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const avail = await request(app.getHttpServer()).get('/v1/perf/availability').expect(200);
    expect(avail.body.available).toEqual(['09:00', '11:00', '14:00']);

    const bench = await request(app.getHttpServer())
      .post('/v1/perf/benchmark')
      .send({ samplesMs: [10, 20, 30, 40, 50, 60, 70, 80, 90, 200] })
      .expect(201);
    expect(bench.body.p50).toBe(50);
    expect(bench.body.p95).toBe(200);

    await app.close();
  }, 15_000);

  it('memangkas operasi lookup slot dan menjaga bounded LRU anti-memory-leak', () => {
    const perf = new PerfService();
    const slots = Array.from({ length: 100 }, (_, i) => `slot-${i}`);
    const booked = Array.from({ length: 50 }, (_, i) => `slot-${i * 2}`);

    const naive = perf.findAvailableNaive(slots, booked);
    const indexed = perf.findAvailableIndexed(slots, booked);
    expect(indexed.available).toEqual(naive.available);
    expect(indexed.ops).toBeLessThan(naive.ops);

    perf.putBoundedCache('k1', 'v1');
    perf.putBoundedCache('k2', 'v2');
    perf.putBoundedCache('k3', 'v3');
    expect(perf.putBoundedCache('k4', 'v4')).toBe(3);
    expect(perf.hasCacheKey('k1')).toBe(false);
    expect(perf.hasCacheKey('k4')).toBe(true);
  });
});
```

### Menjalankan dan menguji

Jalankan script pengujian otomatis dari root folder modul `41-performance-dan-scalability` menggunakan PowerShell:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Atau jalankan langkahnya satu per satu di dalam folder `kode\antrerapi-perf`:

```powershell
cd kode\antrerapi-perf
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-perf@0.1.0 build
> tsc -p tsconfig.build.json

> antrerapi-perf@0.1.0 typecheck
> tsc --noEmit

> antrerapi-perf@0.1.0 test
> vitest run

 ✓ test/perf.spec.ts (2 tests)
   ✓ Modul 41 · Performance, Indexing & Bounded Cache (2)
     ✓ menghitung persentil p50/p95/p99 dan endpoint availability terindeks

 Test Files  1 passed (1)
      Tests  2 passed (2)
LULUS antrerapi-perf
```

Untuk mengambil profil CPU secara langsung saat menjalankan beban lokal pada aplikasi NestJS terkompilasi, Anda dapat menyalakan aplikasi dengan flag `--cpu-prof` lalu menjalankan beban request sebelum menghentikan proses:

```powershell
node --cpu-prof dist/main.js
```

File `.cpuprofile` yang dihasilkan di direktori kerja dapat dibuka di tab **Performance** Chrome DevTools untuk melihat fungsi mana yang memakan waktu CPU paling lama.

## Konvensi & best practice production

Tim backend profesional menangani performa secara sistematis dengan prinsip berikut:

- **Tetapkan anggaran performa (performance budget) berbasis `p95` dan `p99`:** setiap endpoint kritis memiliki target SLA yang diuji otomatis lewat skenario k6 di lingkungan staging sebelum rilis besar.
- **Pertahankan aplikasi tetap stateless:** jangan pernah menaruh state sesi, lock transaksi, atau antrean job penting hanya di memori satu instance NestJS. Gunakan Redis dan PostgreSQL agar instance bisa ditambah atau dimatikan kapan saja tanpa kehilangan data.
- **Selalu gunakan struktur bounded untuk memori dan antrean:** baik cache in-memory (`maxEntries` + TTL) maupun antrean background job harus memiliki batas maksimum yang jelas. Saat batas tercapai, terapkan backpressure (`429` atau `503`) alih-alih membiarkan RAM habis.
- **Selaraskan connection pool dengan topologi pod dan database:** hindari menyetel `connection_limit` besar pada setiap pod. Gunakan PgBouncer dalam mode `transaction` saat jumlah pod berkembang dinamis (seperti di Kubernetes atau Cloud Run).
- **Pertimbangkan adapter Fastify bila bottleneck berada di throughput HTTP:** secara default NestJS memakai Express (`@nestjs/platform-express`). Pada workload dengan ribuan request JSON ringan per detik, bermigrasi ke `@nestjs/platform-fastify` sering kali menurunkan overhead serialisasi dan routing secara signifikan tanpa mengubah struktur controller.
- **Gunakan compression dan payload limit di tempat yang tepat:** pasang batas ukuran body request (misalnya 100 KB–1 MB) agar payload raksasa tidak membebani parser JSON di main thread, dan aktifkan kompresi respons (gzip/brotli) di reverse proxy atau middleware secara selektif.

> [!IMPORTANT]
> **Di production:** Dokumentasikan baseline k6 sebelum optimasi, profil CPU dengan `node --cpu-prof` atau Clinic.js, lakukan satu perbaikan terukur (misalnya mengganti nested loop dengan index `Set`/`Map` atau memindahkan parsing berat), lalu jalankan ulang k6 untuk membuktikan penurunan `p95` dan `p99`. Optimasi tanpa pengukuran sering kali menambah kompleksitas kode pada bagian yang sebenarnya bukan bottleneck.

## Kesalahan umum (anti-pattern)

### 1. Mengukur performa hanya dari rata-rata latency

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
const avgMs = samplesMs.reduce((acc, v) => acc + v, 0) / samplesMs.length;
if (avgMs < 100) {
  console.log('Performa aman untuk rilis');
}
```

Akibatnya: Jika 95 request selesai dalam 15 ms dan 5 request macet selama 1.500 ms, nilai rata-rata tetap terlihat aman di bawah 90 ms. Tim akan melewatkan tail latency berat yang dialami 5% pengguna—dan angka 5% tersebut bisa berarti ratusan pelanggan gagal memesan slot saat jam sibuk.

```typescript
// File: src/perf.service.ts (benar)
  computePercentile(samplesMs: number[], percentile: number): number {
    if (samplesMs.length === 0) return 0;
    const sorted = [...samplesMs].sort((a, b) => a - b);
    const idx = Math.min(sorted.length - 1, Math.ceil((percentile / 100) * sorted.length) - 1);
    return sorted[idx];
  }
```

### 2. Pencarian slot dengan nested loop `O(N * M)` di dalam request handler

```typescript
// File: src/perf.service.ts (salah untuk hot path skala besar)
    for (const s of slots) {
      let taken = false;
      for (const b of booked) {
        ops += 1;
        if (s === b) {
          taken = true;
          break;
        }
      }
      if (!taken) available.push(s);
    }
```

Akibatnya: Ketika jumlah slot $N$ dan daftar booking $M$ membesar, jumlah iterasi tumbuh secara kuadratik `O(N * M)`. Karena JavaScript berjalan di single-threaded event loop, request ini menahan CPU terlalu lama dan memicu event loop lag bagi semua request lain yang datang bersamaan.

```typescript
// File: src/perf.service.ts (benar)
    const bookedSet = new Set<string>();
    for (const b of booked) {
      ops += 1;
      bookedSet.add(b);
    }
    const available: string[] = [];
    for (const s of slots) {
      ops += 1;
      if (!bookedSet.has(s)) available.push(s);
    }
```

### 3. Menyimpan cache di `Map` global tanpa batas kapasitas

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
const scheduleCache = new Map<string, string>();

export function cacheSchedule(tenantDateKey: string, payload: string) {
  scheduleCache.set(tenantDateKey, payload);
}
```

Akibatnya: Setiap kombinasi tenant dan tanggal yang pernah diakses akan menetap di heap selamanya. Garbage collector tidak bisa membebaskannya karena masih direferensikan oleh `Map`, sehingga memori terus naik hingga container terkena `OOMKilled` dan restart di tengah trafik puncak.

```typescript
// File: src/perf.service.ts (benar)
  putBoundedCache(key: string, value: string): number {
    if (this.cache.has(key)) {
      this.cache.delete(key);
    } else if (this.cache.size >= this.maxCacheEntries) {
      const oldestKey = this.cache.keys().next().value!;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
    return this.cache.size;
  }
```

### 4. Memblokir event loop dengan operasi sinkron atau antrean tanpa batas

```typescript
// Pseudo-code, tidak untuk dijalankan (salah)
const pendingJobs: string[] = [];

export function enqueueReminder(jobId: string) {
  // Tidak ada batas antrean maupun backpressure
  pendingJobs.push(jobId);
  return true;
}
```

Akibatnya: Saat layanan pengirim pesan eksternal melambat, `pendingJobs` terus menumpuk tanpa batas hingga menghabiskan memori server. Lebih buruk lagi, jika handler juga memanggil fungsi sinkron berat seperti `crypto.pbkdf2Sync` atau `JSON.stringify` payload raksasa di main thread, seluruh endpoint health check ikut timeout dan load balancer menganggap pod mati.

```typescript
// Pseudo-code, tidak untuk dijalankan (benar)
const MAX_QUEUE = 100;
const pendingJobs: string[] = [];

export function enqueueReminder(jobId: string): boolean {
  if (pendingJobs.length >= MAX_QUEUE) {
    return false; // Tolak cepat dengan HTTP 429/503 agar sistem tidak kolaps
  }
  pendingJobs.push(jobId);
  return true;
}
```

> [!WARNING]
> **Jebakan:** Menjalankan operasi sinkron berat (`pbkdf2Sync`, `fs.readFileSync`, regex kompleks dengan backtracking, atau `JSON.stringify` payload raksasa) di main thread Node.js memblokir seluruh request lain karena sifat single-threaded event loop. Selalu gunakan varian asinkron (`crypto.scrypt` / `argon2`, `fs/promises`) atau pindahkan komputasi CPU berat ke Worker Threads dan background job terpisah.

## Di dunia nyata

Pada **AntreRapi (PT Antre Rapi Nusantara)**, masalah performa pertama kali muncul menjelang akhir pekan ketika puluhan tenant salon kecantikan dan barbershop populer membagikan tautan widget booking secara bersamaan di media sosial. Pengujian beban memakai k6 dengan 50 Virtual Users (VU) menunjukkan bahwa rata-rata waktu respons `GET /v1/availability` hanya 45 ms, tetapi metrik `p95` melonjak melewati 900 ms dan `p99` menyentuh 1.800 ms.

Setelah tim merekam profil CPU dengan `node --cpu-prof` dan menganalisis flame graph-nya, akar masalahnya ternyata bukan di database PostgreSQL, melainkan di lapisan aplikasi NestJS: fungsi pencocokan jadwal melakukan pemindaian linear bersarang (`O(N * M)`) antara ratusan slot waktu mingguan dan ratusan booking aktif milik tenant besar, ditambah parsing ulang objek konfigurasi berulang di jalur panas. Dengan mengganti pemindaian bersarang menjadi lookup `Set` `O(N + M)` dan menambahkan bounded LRU cache berkapasitas terbatas untuk jadwal statis jangka pendek, penggunaan CPU per request turun drastis dan `p95` kembali stabil di bawah target SLA.

Ketika tim kemudian men-scale jumlah pod NestJS secara horizontal dari 2 menjadi 6 pod untuk menghadapi kampanye promo nasional, masalah kedua muncul di PostgreSQL: jumlah koneksi menganggur melonjak karena setiap pod membuka pool koneksinya sendiri. Tim mengatasinya dengan memasang PgBouncer dalam mode `transaction` pooling di depan PostgreSQL dan membatasi antrean pengiriman pengingat WhatsApp menggunakan backpressure agar lonjakan trafik tidak menjatuhkan keseluruhan layanan.

## Latihan

Seluruh latihan berikut dilengkapi file solusi dan test yang dapat dijalankan langsung menggunakan `node --test` pada folder `solusi/latihan-N/`:

1. **[Dasar]** Implementasikan fungsi `percentile(samples, p)` di `solusi/latihan-1/percentile-stats.test.ts` untuk menghitung `p50`, `p95`, dan `p99` dari sampel waktu respons tanpa mengubah urutan array asli.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-1\percentile-stats.test.ts` lulus seluruh asersi untuk `[12, 15, 18, 22, 25, 30, 35, 40, 90, 250]`.
2. **[Menengah]** Ubah pencocokan slot yang tersedia dari pendekatan nested loop `O(N * M)` menjadi lookup berbasis `Set` `O(N + M)` di `solusi/latihan-2/indexed-slot-lookup.test.ts`.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-2\indexed-slot-lookup.test.ts` lulus dan mengembalikan `['09:00', '11:00']` dari input `slots` dan `booked`.
3. **[Menengah]** Bangun mekanisme bounded LRU guard di `solusi/latihan-3/bounded-lru-guard.test.ts` yang membuang entri tertua saat ukuran cache mencapai batas maksimal (`max = 2`).
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-3\bounded-lru-guard.test.ts` lulus dengan ukuran cache tetap `2` dan entri paling awal `'a'` terhapus saat `'c'` masuk.
4. **[Tantangan]** Implementasikan antrean berbatas kapasitas (backpressure queue) di `solusi/latihan-4/backpressure-queue.test.ts` yang menolak tugas baru ketika antrean penuh.
   - *Kriteria selesai:* perintah `node --test .\solusi\latihan-4\backpressure-queue.test.ts` lulus dengan mengembalikan `true` untuk dua item pertama dan `false` saat antrean mencapai `maxQueue = 2`.

## Ringkasan

- **Horizontal scaling mensyaratkan aplikasi stateless:** pindahkan state sesi, rate limit, dan antrean kerja ke penyimpanan eksternal (PostgreSQL atau Redis) agar pod NestJS dapat ditambah atau dimatikan secara elastis di belakang load balancer.
- **Evaluasi performa lewat `p95` dan `p99`, bukan rata-rata:** rata-rata menyembunyikan tail latency yang dirasakan oleh pengguna paling sial saat terjadi lonjakan beban atau event loop lag.
- **Temukan bottleneck dengan profiler sebelum mengoptimasi:** gunakan k6 untuk menciptakan beban terukur serta `node --cpu-prof` atau Clinic.js untuk menemukan fungsi CPU-bound di event loop.
- **Pangkas kompleksitas `O(N * M)` menjadi `O(N + M)`:** bangun indeks `Set` atau `Map` satu kali sebelum iterasi hot path agar main thread Node.js tidak terblokir.
- **Cegah memory leak dengan bounded LRU cache:** setiap cache in-memory wajib memiliki kapasitas maksimal dan mekanisme eviksi agar container tidak berakhir `OOMKilled`.
- **Lindungi database dan memori dengan pooling serta backpressure:** gunakan PgBouncer untuk membatasi koneksi fisik ke PostgreSQL saat pod bertambah, dan tolak beban berlebih secara cepat (`429`/`503`) ketika antrean penuh.

## Referensi resmi

- [Node.js Diagnostics: Flame Graphs & CPU Profiling](https://nodejs.org/en/learn/diagnostics/flame-graphs)
- [Node.js Documentation: The Node.js Event Loop](https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick)
- [Grafana k6 Documentation](https://grafana.com/docs/k6/latest/)
- [NestJS Documentation: Performance (Fastify)](https://docs.nestjs.com/techniques/performance)
- [Prisma Documentation: Connection Management](https://www.prisma.io/docs/orm/prisma-client/setup-and-configuration/databases-connections/connection-management)
- [PgBouncer Documentation](https://www.pgbouncer.org/usage.html)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md):

- [ ] Perhitungan metrik `p50`, `p95`, dan `p99` terdokumentasi sebagai baseline uji beban endpoint `GET /v1/availability` dan `POST /v1/bookings`.
- [ ] Pencocokan slot jadwal di hot path memakai lookup terindeks `Set`/`Map` (`O(N + M)`) tanpa nested loop kuadratik.
- [ ] Cache in-memory (bila dipakai di pod) dibatasi kapasitasnya dengan kebijakan eviksi LRU agar bebas dari memory leak.
- [ ] Ukuran connection pool database dan batas antrean kerja (backpressure) terkonfigurasi selaras dengan arsitektur stateless multi-instance.

---

← [40 · GraphQL & real-time](../40-graphql-dan-real-time/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) →
