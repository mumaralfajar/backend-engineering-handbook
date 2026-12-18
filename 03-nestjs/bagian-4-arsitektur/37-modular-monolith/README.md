# Modul 37 · Modular monolith

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Modul 35 · Arsitektur aplikasi](../35-arsitektur-aplikasi/README.md), [Modul 36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md)

Di modul 35 dan 36, Anda sudah menata kode **AntreRapi (PT Antre Rapi Nusantara)** memakai gaya arsitektur yang jelas serta memodelkan aggregate seperti `Booking` dan `Subscription` di dalam masing-masing [bounded context](../../../05-lampiran/glosarium.md#bounded-context). Namun, ada satu celah yang masih terbuka lebar di aplikasi NestJS: secara default, tidak ada mekanisme compiler TypeScript maupun NestJS yang melarang developer di modul `booking` mengimpor langsung repository, store, atau tabel milik modul `billing` hanya karena "butuh cepat satu field". Ketika jalur pintas seperti itu menumpuk selama berbulan-bulan, aplikasi yang semula rapi pelan-pelan berubah menjadi bola lumpur (*big ball of mud*) yang mustahil di-refactor atau diekstrak menjadi service terpisah.

Modul ini membahas cara membangun [modular monolith](../../../05-lampiran/glosarium.md#modular-monolith) yang benar-benar terjaga batasnya di NestJS 12 dan TypeScript 7. Anda akan merancang kontrak publik eksplisit lewat barrel `index.ts` dan folder `internal/` yang tertutup, menegakkan batas impor antarmodul secara otomatis di CI memakai `dependency-cruiser`, memutus [circular dependency](../../../05-lampiran/glosarium.md#circular-dependency) tanpa memakai `forwardRef()` sebagai tambalan, memisahkan kepemilikan schema dan tabel database per modul, serta menguji batas tersebut lewat project simulasi `antrerapi-modmon`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan [monolith](../../../05-lampiran/glosarium.md#monolith) terstruktur ([modular monolith](../../../05-lampiran/glosarium.md#modular-monolith)) dari bola lumpur (*big ball of mud*) maupun microservices prematur berdasarkan biaya koordinasi, konsistensi transaksi, dan batas kegagalan (*blast radius*).
2. Merancang modul NestJS bergaya [package by feature](../../../05-lampiran/glosarium.md#package-by-feature) yang memiliki kontrak publik eksplisit melalui `index.ts` (public barrel) dan memisahkan detail implementasi di dalam folder `internal/`.
3. Menegakkan aturan batas impor antarmodul secara otomatis dengan `dependency-cruiser` (serta pemindai statis lokal) agar pelanggaran impor lintas `internal/` gagal di pipeline CI sebelum kode di-merge.
4. Mendeteksi dan memutus [circular dependency](../../../05-lampiran/glosarium.md#circular-dependency) antarmodul dengan membalik arah ketergantungan ke public [facade](../../../05-lampiran/glosarium.md#facade) atau [domain event](../../../05-lampiran/glosarium.md#domain-event) asinkron (`EventEmitter2`), tanpa bergantung pada `forwardRef()`.
5. Merancang isolasi kepemilikan tabel dan schema database per modul agar ekstraksi modul menuju microservice terpisah di modul berikutnya tidak menuntut penulisan ulang logika bisnis.

## Konsep

### Masalah yang diselesaikan

Pada fase awal pertumbuhan **AntreRapi (PT Antre Rapi Nusantara)**, seluruh fitur berjalan dalam satu aplikasi NestJS: manajemen tenant, katalog layanan, penjadwalan staf, booking pelanggan, penagihan langganan, dan pengiriman notifikasi WhatsApp/email. Satu unit deployment seperti ini membuat tim kecil bisa bergerak cepat: cukup satu repository, satu proses Node.js, satu pipeline build, dan transaksi ACID PostgreSQL saat menyimpan booking.

Masalah muncul ketika jumlah developer dan kompleksitas aturan bisnis bertambah. Misalnya, aturan bisnis `BR-23` mewajibkan sistem memeriksa kuota booking bulanan tenant sebelum mengonfirmasi booking baru. Karena modul `booking` dan modul `billing` berada di satu repository yang sama, seorang engineer yang dikejar tenggat waktu sangat tergoda untuk langsung mengimpor `InternalBillingStore` atau `SubscriptionRepository` dari folder internal modul `billing`, atau bahkan menulis query Prisma `JOIN` langsung ke tabel `subscriptions` dari dalam service `booking`.

Dalam jangka pendek, jalan pintas itu terasa menghemat sepuluh menit. Dalam jangka menengah, efeknya merusak seluruh arsitektur:

- **Ketergantungan tersembunyi (*hidden coupling*):** Mengubah struktur map internal atau nama kolom di modul `billing` tiba-tiba memecahkan unit test modul `booking`, meskipun kontrak publik `billing` tidak pernah berubah.
- **Siklus ketergantungan (*circular dependency*):** Modul `booking` mengimpor `billing`, lalu beberapa minggu kemudian `billing` butuh memeriksa jumlah booking aktif sehingga ikut mengimpor `booking`. Startup NestJS gagal dengan error resolusi [dependency injection](../../../05-lampiran/glosarium.md#dependency-injection), lalu tim menambalnya dengan `forwardRef()` yang justru mengaburkan akar masalah.
- **Kelumpuhan ekstraksi service:** Ketika beban pengiriman notifikasi atau penagihan meningkat dan tim ingin memisahkan `BillingModule` menjadi `billing-service` tersendiri (target Milestone M3), pemisahan hampir mustahil dilakukan cepat karena kode `booking` sudah terikat ke kelas internal dan tabel milik `billing`.

Di sisi lain, langsung memecah sistem sejak hari pertama menjadi puluhan microservices juga bukan solusi. Tanpa keahlian operasional terdistribusi, microservices prematur hanya memindahkan kekacauan dari panggilan fungsi dalam memori menjadi panggilan jaringan yang lambat, sulit di-debug, dan rentan kegagalan parsial. Modular monolith menyelesaikan dilema ini: ia mempertahankan kesederhanaan operasional satu proses deployment, tetapi menegakkan isolasi batas antarmodul seketat microservices.

### Monolith terstruktur vs big ball of mud vs microservices prematur

Banyak tim menyamakan kata "monolith" dengan "kode berantakan". Padahal, monolith hanyalah topologi deployment (satu artefak yang dijalankan dalam satu proses), bukan gaya arsitektur. Sebuah monolith bisa terstruktur sangat rapi (*modular monolith*), atau bisa membusuk menjadi *big ball of mud* tempat semua file saling mengimpor tanpa batas.

Tabel berikut merangkum trade-off nyata di antara ketiga pendekatan saat membangun backend SaaS seperti AntreRapi:

| Aspek | Big ball of mud | Modular monolith | Microservices prematur |
|---|---|---|---|
| Unit deployment | Satu proses | Satu proses | Banyak proses terpisah |
| Batas modul | Tidak ada; semua file bebas mengimpor file lain | Tegas; hanya lewat `index.ts` publik dan kontrak event | Tegas secara fisik lewat jaringan (HTTP/gRPC/NATS) |
| Komunikasi lintas domain | Panggilan langsung ke repository/helper internal | Panggilan method facade publik atau event bus internal | RPC / message broker lewat jaringan |
| Konsistensi transaksi | Satu transaksi ACID database | Satu transaksi ACID (atau outbox untuk event) | Eventual consistency dan pola Saga |
| Latensi panggilan | Sub-mikrodetik (in-memory) | Sub-mikrodetik (in-memory) | Milidetik + serialisasi + risiko timeout jaringan |
| Refactoring batas domain | Sangat mahal dan berisiko | Murah; cukup memindahkan kelas atau kontrak di satu repo | Sangat mahal; butuh migrasi API, versioning, dan koordinasi deploy |
| Kompleksitas operasional | Rendah | Rendah | Tinggi (service discovery, distributed tracing, circuit breaker) |
| Kesiapan ekstraksi | Nyaris mustahil tanpa rewrite | Tinggi; modul sudah punya batas API dan kepemilikan data sendiri | Sudah terpisah, tetapi sering salah batas karena domain belum matang |

Pelajaran penting dari tabel tersebut adalah **waktu yang tepat untuk memisahkan batas**. Saat domain bisnis AntreRapi masih berevolusi—misalnya cara menghitung kuota plan Free, Pro, dan Business atau kebijakan *grace period*—batas antarmodul hampir pasti mengalami penyesuaian. Di dalam modular monolith, menggeser tanggung jawab dari satu modul ke modul lain cukup dilakukan lewat refactor TypeScript dan test di satu repository. Jika Anda sudah terlanjur memecahnya menjadi microservice lewat jaringan sejak awal, setiap salah tebak batas domain akan memaksa Anda merombak kontrak API lintas service, skema message broker, dan urutan deployment beberapa service sekaligus.

> [!NOTE]
> Modular monolith bukan berarti "tidak boleh menjadi microservices selamanya". Sebaliknya, modular monolith adalah cara paling aman untuk **memvalidasi batas bounded context** sebelum membayar pajak operasional sistem terdistribusi di Modul 39.

### Package by feature dan kontrak publik (`index.ts` + `internal/`)

Di NestJS, banyak developer mengira bahwa tidak memasukkan sebuah provider ke array `exports: [...]` di `@Module(...)` sudah cukup untuk menyembunyikan provider tersebut dari modul lain. **Asumsi ini keliru dan berbahaya.**

Decorator `@Module({ providers: [...], exports: [...] })` hanya mengatur visibilitas **runtime Dependency Injection container** milik NestJS. Ia **tidak** mengatur visibilitas statis di level compiler TypeScript maupun bundler ESM. Artinya, meskipun `BillingModule` tidak mengekspor `InternalBillingStore`, tidak ada yang mencegah file di `src/modules/booking/` menulis:

- `import { InternalBillingStore } from '../billing/internal/billing.store.js';`
- lalu memanggil `new InternalBillingStore()` secara langsung, atau memakainya sebagai tipe parameter, atau bahkan mendaftarkannya ulang di `providers` milik `BookingModule`.

Compiler TypeScript (`tsc`) akan meloloskan kode tersebut tanpa satu pun warning karena di sistem modul ECMAScript/TypeScript tidak ada access modifier tingkat package seperti `internal` di C# atau *package-private* di Java. Semua file `.ts` di dalam proyek yang sama pada dasarnya dapat diimpor oleh file lain selama path relatifnya valid.

Untuk menutup celah ini, kita menggabungkan struktur folder [package by feature](../../../05-lampiran/glosarium.md#package-by-feature) dengan konvensi **Public Barrel (`index.ts`) + folder `internal/`**:

```mermaid
flowchart LR
    BK["Module Booking"] -->|"Boleh: import ../billing/index.js"| PUB["Billing Public API (index.ts)"]
    BK -.->|"DILARANG CI (dependency-cruiser)"| INT["billing/internal/billing.store.ts"]
    PUB --> INT
```

Aturannya sederhana namun tegas:

1. **Setiap modul hanya punya satu pintu masuk publik:** `src/modules/<nama-modul>/index.ts`. File ini bertindak sebagai *barrel* yang mengekspor kontrak resmi modul tersebut: facade atau public API service (misalnya `BillingPublicApi`), DTO request/response lintas modul, tipe error publik, serta definisi kontrak domain event.
2. **Semua detail implementasi tinggal di `internal/`:** store in-memory, repository Prisma, entity domain privat, helper kalkulasi, dan mapper internal diletakkan di dalam `src/modules/<nama-modul>/internal/`. Tidak ada modul luar yang boleh mengimpor path yang mengandung `/internal/`.
3. **Konvensi file `.ts` vs ekstensi `.js` pada impor ESM:** Pada project NestJS 12 yang memakai `"type": "module"` dengan `"moduleResolution": "nodenext"` di `tsconfig.json`, setiap pernyataan `import` lokal di TypeScript wajib menulis ekstensi keluaran `.js` (misalnya `from '../billing/index.js'`), meskipun file sumbernya berekstensi `.ts`. Aturan pemindai batas impor harus memeriksa pola path relatif yang menunjuk ke `internal/`, terlepas dari apakah diakhiri `.js` atau tanpa ekstensi.

Mari kita lihat implementasi nyatanya di folder `kode/antrerapi-modmon`. Pertama, modul `billing` menyimpan state kuota penggunaan bulanan di dalam `internal/billing.store.ts`:

```typescript
// File: kode/antrerapi-modmon/src/modules/billing/internal/billing.store.ts
export class InternalBillingStore {
  private readonly monthlyUsage = new Map<string, number>([['ten-a', 49]]);
  private readonly monthlyLimit = new Map<string, number>([['ten-a', 50]]);

  getUsage(tenantId: string): { used: number; limit: number } {
    return {
      used: this.monthlyUsage.get(tenantId) ?? 0,
      limit: this.monthlyLimit.get(tenantId) ?? 50,
    };
  }

  increment(tenantId: string): void {
    this.monthlyUsage.set(tenantId, (this.monthlyUsage.get(tenantId) ?? 0) + 1);
  }
}
```

Perhatikan bahwa `InternalBillingStore` memegang struktur data mentah (`Map<string, number>`) beserta angka default limit (`50`). Jika modul `booking` diizinkan mengimpor `InternalBillingStore` langsung, `booking` bisa memanggil `increment()` tanpa validasi atau membaca `monthlyUsage` secara langsung—sehingga jika besok `billing` mengganti mekanisme penyimpanan dari counter bulanan menjadi sistem kredit token, kode di `booking` ikut rusak.

Sebagai gantinya, `src/modules/billing/index.ts` mengekspor `BillingPublicApi` sebagai satu-satunya kontrak publik yang stabil:

```typescript
// File: kode/antrerapi-modmon/src/modules/billing/index.ts
import { Injectable } from '@nestjs/common';
import { InternalBillingStore } from './internal/billing.store.js';

@Injectable()
export class BillingPublicApi {
  private readonly store = new InternalBillingStore();

  canCreateBooking(tenantId: string): boolean {
    const { used, limit } = this.store.getUsage(tenantId);
    return used < limit;
  }

  recordBookingUsage(tenantId: string): void {
    this.store.increment(tenantId);
  }
}
```

Di sisi konsumen, `BookingFacade` hanya mengenal `BillingPublicApi` yang diimpor dari `'../billing/index.js'` dan di-inject lewat constructor NestJS:

```typescript
// File: kode/antrerapi-modmon/src/modules/booking/booking.facade.ts
import { HttpException, Injectable } from '@nestjs/common';
import { BillingPublicApi } from '../billing/index.js';

@Injectable()
export class BookingFacade {
  private readonly billing: BillingPublicApi;

  constructor(billing: BillingPublicApi) {
    this.billing = billing;
  }

  createBooking(tenantId: string, bookingId: string): { bookingId: string; status: string } {
    if (!this.billing.canCreateBooking(tenantId)) {
      throw new HttpException('BR-23: Kuota booking bulanan habis', 402);
    }
    this.billing.recordBookingUsage(tenantId);
    return { bookingId, status: 'CONFIRMED' };
  }
}
```

Desain ini memberikan dua keuntungan langsung:

- **Enkapsulasi penuh:** `BookingFacade` tidak tahu dan tidak peduli apakah kuota `ten-a` disimpan di `Map`, Redis counter, PostgreSQL, atau diambil lewat NATS dari `billing-service` terpisah. Selama kontrak method `canCreateBooking` dan `recordBookingUsage` dipertahankan, implementasi internal `billing` bebas berevolusi.
- **Mudah diuji terisolasi:** Saat menulis unit test untuk `BookingFacade`, Anda cukup membuat stub sederhana untuk `BillingPublicApi` dengan dua method tersebut, tanpa perlu menyentuh detail penyimpanan internal `billing`.

### Penegakan batas impor otomatis dengan `dependency-cruiser`

Aturan arsitektur yang hanya ditulis di dokumen Confluence atau diucapkan saat onboarding hampir selalu runtuh dalam tiga bulan pertama. Ketika fitur harus rilis sore itu juga, developer baru yang belum hafal struktur folder akan mengikuti saran auto-import IDE (`Ctrl+.` di VS Code). Jika IDE menyarankan `import { InternalBillingStore } from '../billing/internal/billing.store.js'`, tanpa penjaga otomatis kode itu akan lolos `tsc`, lolos unit test, lolos review sekilas, dan masuk ke branch utama.

Di ekosistem TypeScript/Node.js, alat standar industri untuk menegakkan aturan graf dependensi adalah **dependency-cruiser**. Tool ini mem-parsing seluruh file TypeScript dan JavaScript di proyek Anda, menyelesaikan alias path `tsconfig.json`, membangun graf ketergantungan penuh, lalu mengevaluasi daftar aturan larangan (*forbidden rules*) dengan exit code non-zero jika ada satu saja pelanggaran.

Aturan `dependency-cruiser` di file `.dependency-cruiser.cjs` pada proyek production umumnya mencakup tiga pagar utama:

1. **Larangan impor lintas `internal/`:** Sebuah file di `src/modules/<modulA>/...` dilarang mengimpor file apa pun di `src/modules/<modulB>/internal/...` bila `<modulA> !== <modulB>`.
2. **Larangan melewati barrel `index.ts`:** Sebuah modul hanya boleh mengimpor `src/modules/<modulB>/index.ts` (atau `index.js` pada ESM), bukan file internal maupun file non-index lainnya di dalam folder `<modulB>` (misalnya dilarang mengimpor `../booking/booking.facade.js` langsung jika pintu resminya adalah `../booking/index.js`).
3. **Larangan circular dependency (`no-circular`):** Setiap siklus antarfile maupun antarmodul (`a -> b -> a`) langsung ditolak.

Di dalam lab offline `kode/antrerapi-modmon`, agar proyek tetap ringan dan tidak bergantung pada konfigurasi AST kompleks saat dijalankan tanpa internet, `src/boundary-checker.ts` menyediakan simulasi aturan `dependency-cruiser` berbasis pemindaian statis file TypeScript di dalam `src/modules/`:

```typescript
// File: kode/antrerapi-modmon/src/boundary-checker.ts
import fs from 'node:fs';
import path from 'node:path';

export function checkCrossModuleInternalImports(srcRoot: string): string[] {
  const violations: string[] = [];
  const modulesDir = path.join(srcRoot, 'modules');
  if (!fs.existsSync(modulesDir)) return violations;

  for (const modName of fs.readdirSync(modulesDir)) {
    const modDir = path.join(modulesDir, modName);
    for (const file of walkTs(modDir)) {
      const content = fs.readFileSync(file, 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const match = line.match(/from\s+['"]([^'"]+)['"]/);
        if (!match) continue;
        const spec = match[1];
        if (spec.includes('/internal/') && spec.startsWith('..')) {
          violations.push(`${path.relative(srcRoot, file)} -> ${spec}`);
        }
      }
    }
  }
  return violations;
}

export function hasForbiddenInternalImport(sourceCode: string): boolean {
  return /from\s+['"]\.\.[^'"]*\/internal\/[^'"]+['"]/.test(sourceCode);
}

function walkTs(dir: string, out: string[] = []): string[] {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkTs(p, out);
    else if (ent.name.endsWith('.ts')) out.push(p);
  }
  return out;
}
```

Mari kita cermati cara kerja dan batasan sadar dari `checkCrossModuleInternalImports` di atas:

- Ia menelusuri setiap modul di `src/modules/<modName>`, membaca semua file `.ts` secara rekursif, dan mengekstrak specifier dari pernyataan `from '...'`.
- Kondisi `spec.includes('/internal/') && spec.startsWith('..')` membedakan impor internal milik modul sendiri (misalnya `./internal/billing.store.js` di dalam `billing/index.ts`, yang **sah**) dari impor lintas modul yang naik keluar folder modul (`../billing/internal/...`, yang **terlarang**).
- Perlu Anda catat bahwa pemindai regex baris-per-baris ini adalah **simulasi edukasi** untuk memverifikasi konsep di unit test Vitest. Di proyek production, regex sederhana bisa terlewat oleh *multi-line import*, *dynamic `import()`*, *re-export* `export * from ...`, atau *path alias* `tsconfig` seperti `@modules/billing/internal/...`. Karena itu di production kita tetap wajib menjalankan `npx dependency-cruiser src --config .dependency-cruiser.cjs` pada pipeline CI.

### Menghindari circular dependency dan memutus siklus dengan event

Ketika dua modul saling membutuhkan, muncul [circular dependency](../../../05-lampiran/glosarium.md#circular-dependency): modul `Booking` bergantung pada `Notification` (untuk mengirim konfirmasi booking), dan di saat yang sama modul `Notification` bergantung pada `Booking` (untuk mengambil detail jadwal dan nama layanan pelanggan). Pada NestJS, kondisi ini membuat IoC container tidak bisa menentukan modul atau provider mana yang harus diinstansiasi lebih dulu, lalu melempar error startup `Nest cannot resolve dependencies` atau menyuntikkan `undefined` ke dalam constructor.

NestJS menyediakan fungsi `forwardRef(() => ...)` sebagai mekanisme darurat untuk menunda resolusi referensi kelas/modul. Namun di modular monolith, **memakai `forwardRef()` untuk menambal siklus antarmodul adalah gejala desain yang buruk**. Alasannya:

1. **Mengaburkan arah dependensi:** Jika A dan B saling menunjuk, Anda tidak lagi punya dua modul independen, melainkan satu modul raksasa yang terbelah dua. Keduanya tidak bisa diuji secara terpisah tanpa ikut mem-bootstrap pasangannya, dan keduanya tidak mungkin diekstrak satu per satu ke microservice.
2. **Menyulitkan pengujian dan startup:** Setiap penambahan dependency baru di salah satu modul berpotensi memicu error resolusi DI tersembunyi atau `undefined` pada runtime bila urutan import ESM berubah.

Ada tiga cara sehat untuk memutus siklus antarmodul, diurutkan dari yang paling sederhana hingga yang paling longgar keterikatannya:

1. **Ekstrak kontrak bersama atau balik arah (*Dependency Inversion*):** Jika `Booking` dan `Billing` sama-sama butuh membaca profil dasar tenant (zona waktu, status aktif), jangan buat `Billing` mengimpor `Booking` atau sebaliknya; pindahkan kebutuhan baca tersebut ke modul hulu (`TenancyModule`) sehingga graf dependensi berbentuk *Directed Acyclic Graph* (DAG) satu arah.
2. **Jadikan panggilan sinkron tetap satu arah lewat public facade:** Seperti pada `antrerapi-modmon`, `BookingFacade` memanggil `BillingPublicApi` secara sinkron untuk cek kuota `BR-23`, tetapi `BillingPublicApi` **tidak pernah** memanggil balik `BookingFacade`.
3. **Putus komunikasi balik dengan domain event asinkron:** Ketika `Booking` selesai mengonfirmasi booking dan modul `Notification` atau `Billing` (atau analitik) perlu bereaksi, `Booking` cukup memancarkan event `booking.confirmed` melalui event bus internal (`EventEmitter2` dari `@nestjs/event-emitter`). Modul `Notification` mendaftarkan listener `@OnEvent('booking.confirmed')` dan menerima payload event (yang sudah berisi `bookingId`, `tenantId`, `customerContact`, dan waktu jadwal) sehingga `Notification` tidak perlu mengimpor `Booking` sama sekali.

```mermaid
flowchart LR
    subgraph Sebelum["Sebelum (Siklus terlarang)"]
        B1["BookingModule"] -->|"kirim pengingat"| N1["NotificationModule"]
        N1 -->|"ambil detail booking"| B1
    end
    subgraph Sesudah["Sesudah (Bebas siklus via Event)"]
        B2["BookingModule"] -->|"emit booking.confirmed"| BUS["Event Bus (EventEmitter2)"]
        BUS -->|"subscribe"| N2["NotificationModule"]
    end
```

Perhatikan trade-off penting saat beralih ke event internal:

- **Payload event harus lengkap (*fat event*) atau memicu pembacaan satu arah:** Jika event `booking.confirmed` hanya membawa `bookingId` lalu listener di `Notification` memanggil balik `BookingPublicApi` untuk mengambil detail, siklus antarmodul memang terputus di level DI bila dipisahkan, tetapi secara logika ketergantungan balik tetap ada. Sebaiknya sertakan data yang memang dibutuhkan penerima di kontrak event (misalnya `bookingId`, `tenantId`, `serviceName`, `startAtUtc`), tanpa membocorkan entity internal `Booking`.
- **Pertimbangkan jaminan pengiriman:** Di dalam satu proses NestJS, `EventEmitter2` berjalan di memori. Jika proses crash tepat setelah database `booking` di-commit tetapi sebelum handler notifikasi selesai mengirim pesan WhatsApp, notifikasi bisa hilang. Untuk efek samping kritikal di production AntreRapi (pengiriman WhatsApp dan pencatatan billing), kombinasikan pola event dengan **Transactional Outbox** dan worker antrean (BullMQ) yang sudah Anda pelajari di Modul 31–32.

### Isolasi kepemilikan data dan schema per modul

Isolasi di level kode TypeScript akan sia-sia apabila di level database semua modul tetap bebas membaca dan menulis ke tabel yang sama. Bayangkan jika `BookingFacade` sudah rapi hanya memanggil `BillingPublicApi` di kode NestJS, tetapi di repository Prisma-nya modul `booking` menjalankan raw query `SELECT plan_tier FROM billing_subscriptions WHERE tenant_id = $1` atau melakukan `INNER JOIN` langsung ke tabel `invoices`.

Begitu sebuah modul menyentuh tabel milik modul lain secara langsung:

- **Migrasi database menjadi berisiko tinggi:** Tim `billing` tidak bisa mengganti nama kolom, menormalisasi tabel, atau memindahkan data langganan karena query di modul `booking` akan meledak saat runtime.
- **Ekstraksi microservice terblokir:** Ketika `billing` hendak dipisahkan ke database atau instance PostgreSQL tersendiri di Milestone M3, setiap `JOIN` lintas modul harus dibongkar dan diganti dengan sinkronisasi data atau panggilan API.

Prinsip kepemilikan data di modular monolith adalah **satu tabel hanya dimiliki oleh tepat satu modul**:

1. **Schema terpisah atau konvensi prefix kepemilikan:** Di PostgreSQL, Anda dapat memisahkan tabel berdasarkan schema (misalnya `booking.bookings`, `billing.subscriptions`, `billing.invoices`, `notification.outbox_messages`) atau memakai kepemilikan tabel eksplisit di dalam satu schema dengan aturan akses yang diaudit.
2. **Referensi lintas modul hanya lewat ID primitif:** Tabel `booking.bookings` boleh menyimpan kolom `tenant_id` atau `service_id` bertipe `UUID`/`string`, tetapi **tidak** memasang foreign key constraint database lintas batas ke tabel milik modul yang kelak akan diekstrak ke database terpisah (seperti `billing`). Integritas referensial dijaga di level aplikasi lewat kontrak public API dan validasi event.
3. **Kebutuhan laporan lintas modul diselesaikan lewat Read Model:** Jika dashboard admin butuh menampilkan daftar booking sekaligus status tagihan dalam satu tampilan, jangan lakukan `JOIN` lintas tabel internal. Buat proyeksi data (*read model*) khusus analitik yang diperbarui dari domain event—pola yang akan Anda dalami di Modul 38 (CQRS & event sourcing).

> [!NOTE]
> Jika Anda terbiasa dengan ASP.NET Core (Modul 35), ingat bahwa compiler .NET (`dotnet build`) pun tidak otomatis menolak `<ProjectReference>` yang melanggar aturan Clean/Hexagonal; tim .NET menegakkannya lewat architecture test (`NetArchTest` / `ArchUnitNET`). Di TypeScript/NestJS, posisinya identik: `tsc` tidak menolak impor lintas `internal/`, sehingga kita wajib menegakkannya lewat `dependency-cruiser` atau test batas modul di CI.

### Batasan lab simulasi in-memory vs infrastruktur production

Sebelum masuk ke bagian praktik, penting untuk membedakan secara jujur apa yang disimulasikan oleh lab offline `./kode/antrerapi-modmon` dibandingkan arsitektur production **AntreRapi**:

| Komponen | Di lab offline (`kode/antrerapi-modmon`) | Di infrastruktur production AntreRapi |
|---|---|---|
| Penyimpanan data `billing` | `InternalBillingStore` memakai `Map` di memori proses | PostgreSQL dengan schema/tabel milik `BillingModule` via Prisma 7 + isolasi RLS per tenant |
| Penegak batas impor | `boundary-checker.ts` (pemindai statis ringan di unit test Vitest) | `npx dependency-cruiser` di pipeline GitHub Actions dengan resolusi AST TypeScript penuh |
| Komunikasi antarmodul asinkron | `node:events` (`EventEmitter`) di unit test latihan | `@nestjs/event-emitter` (`EventEmitter2`) di dalam monolith, ditambah Transactional Outbox + BullMQ/NATS untuk keandalan antar-service |
| Pemisahan proses | Semua modul berjalan dalam satu `AppModule` NestJS | `BillingModule` dan `NotificationModule` siap diekstrak menjadi service terpisah di atas transport NATS (Modul 39) |

Memahami batas simulasi ini menghindarkan Anda dari rasa aman palsu: test di `antrerapi-modmon` membuktikan pola desain kontrak publik dan deteksi impor terlarang, bukan menggantikan `dependency-cruiser` dan isolasi schema database di sistem production.

## Praktik

Pada bagian ini, kita akan menelusuri struktur proyek `kode/antrerapi-modmon` langkah demi langkah untuk melihat bagaimana batas modul, public barrel, DI NestJS, dan unit test batas impor dirangkai dan diverifikasi.

Struktur folder proyek `kode/antrerapi-modmon` adalah sebagai berikut:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-modmon/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── boundary-checker.ts
    │   └── modules/
    │       ├── billing/
    │       │   ├── index.ts
    │       │   └── internal/
    │       │       └── billing.store.ts
    │       └── booking/
    │           ├── booking.facade.ts
    │           └── index.ts
    └── test/
        └── modmon.spec.ts
```

### Langkah 1 · Memeriksa konfigurasi TypeScript ESM dan dependensi

Proyek `antrerapi-modmon` menggunakan NestJS `12.6.3`, TypeScript `7.0.2`, dan Vitest `5.1.2` dalam mode ECMAScript Modules (`"type": "module"`). Mari periksa konfigurasi di `package.json`:

File `kode/antrerapi-modmon/package.json`:

```json
{
  "name": "antrerapi-modmon",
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

Semua versi dependency di-pin secara eksplisit tanpa range `^` atau `~` agar hasil build di mesin lokal dan CI identik. Pada `tsconfig.json`, opsi `"strict": true`, `"module": "nodenext"`, `"moduleResolution": "nodenext"`, serta `"emitDecoratorMetadata": true` diaktifkan agar decorator NestJS (`@Injectable()`, `@Module()`) bekerja dengan benar bersama `unplugin-swc` di Vitest:

```json
// File: kode/antrerapi-modmon/tsconfig.json
{
  "compilerOptions": {
    "target": "es2024",
    "module": "nodenext",
    "moduleResolution": "nodenext",
    "outDir": "./dist",
    "rootDir": ".",
    "strict": true,
    "noImplicitOverride": true,
    "experimentalDecorators": true,
    "emitDecoratorMetadata": true,
    "skipLibCheck": true,
    "esModuleInterop": true,
    "types": ["node"]
  },
  "include": ["src/**/*.ts", "test/**/*.ts", "vitest.config.ts"]
}
```

### Langkah 2 · Menyembunyikan detail penyimpanan di `billing/internal/` dan mengekspor kontrak publik

Modul `billing` memisahkan detail penyimpanan kuota bulanan ke dalam `src/modules/billing/internal/billing.store.ts`. Tenant `'ten-a'` disiapkan dengan pemakaian awal `49` dari batas `50`, sehingga satu booking baru masih diizinkan sebelum kuota habis (`BR-23`).

Kemudian `src/modules/billing/index.ts` membungkus store internal tersebut di balik class `@Injectable()` bernama `BillingPublicApi`. Hanya `BillingPublicApi` yang diekspor dari `index.ts`; `InternalBillingStore` tidak pernah diekspor keluar dari folder `billing/`.

### Langkah 3 · Mengonsumsi kontrak publik dari modul `booking` dan merangkainya di `AppModule`

Modul `booking` memiliki dua file: `booking.facade.ts` yang mengimpor `BillingPublicApi` secara sah dari `'../billing/index.js'`, dan `index.ts` sebagai barrel publik modul `booking`:

```typescript
// File: kode/antrerapi-modmon/src/modules/booking/index.ts
export { BookingFacade } from './booking.facade.js';
```

Jika kuota tenant habis (`!this.billing.canCreateBooking(tenantId)`), `BookingFacade.createBooking` melempar `HttpException('BR-23: Kuota booking bulanan habis', 402)`. Jika kuota masih tersedia, ia memanggil `this.billing.recordBookingUsage(tenantId)` lalu mengembalikan `{ bookingId, status: 'CONFIRMED' }`.

Kedua public API/facade tersebut kemudian didaftarkan di `AppModule`:

```typescript
// File: kode/antrerapi-modmon/src/app.module.ts
import { Module } from '@nestjs/common';
import { BillingPublicApi } from './modules/billing/index.js';
import { BookingFacade } from './modules/booking/index.js';

@Module({
  providers: [BillingPublicApi, BookingFacade],
  exports: [BookingFacade],
})
export class AppModule {}
```

Perhatikan bahwa `AppModule` juga hanya mengimpor dari barrel `index.js` masing-masing modul, bukan langsung ke `booking.facade.js` maupun `billing.store.js`. Pada aplikasi yang lebih besar, setiap fitur memiliki `BillingModule` dan `BookingModule` tersendiri yang masing-masing hanya mengekspor `BillingPublicApi` dan `BookingFacade`, lalu `AppModule` cukup mengimpor kedua `@Module` tersebut.

### Langkah 4 · Menguji perilaku bisnis dan menegakkan aturan batas impor

File `test/modmon.spec.ts` memverifikasi dua hal sekaligus: alur bisnis lintas modul yang sah melalui DI NestJS, dan kepatuhan seluruh folder `src/` terhadap aturan larangan impor lintas `internal/`:

```typescript
// File: kode/antrerapi-modmon/test/modmon.spec.ts
import 'reflect-metadata';
import path from 'node:path';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { checkCrossModuleInternalImports, hasForbiddenInternalImport } from '../src/boundary-checker.js';
import { BookingFacade } from '../src/modules/booking/index.js';

describe('Modul 37 · Modular Monolith Boundaries', () => {
  it('mengizinkan komunikasi antarmodul lewat public barrel index.ts', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const booking = moduleRef.get(BookingFacade);

    const ok = booking.createBooking('ten-a', 'bk-50');
    expect(ok.status).toBe('CONFIRMED');
    expect(() => booking.createBooking('ten-a', 'bk-51')).toThrow();
  });

  it('menegakkan aturan batas impor ala dependency-cruiser', () => {
    const srcRoot = path.resolve(import.meta.dirname, '../src');
    expect(checkCrossModuleInternalImports(srcRoot)).toEqual([]);

    const badSnippet = `import { InternalBillingStore } from '../billing/internal/billing.store.js';`;
    expect(hasForbiddenInternalImport(badSnippet)).toBe(true);
  });
});
```

Test pertama membuktikan bahwa `ten-a` berhasil membuat booking ke-50 (`CONFIRMED`), lalu panggilan ke-51 melempar `HttpException` karena batas kuota 50 tercapai. Test kedua memastikan tidak ada satu pun file di `src/modules/` yang melanggar batas `internal/`, sekaligus memverifikasi bahwa snippet impor terlarang terdeteksi oleh `hasForbiddenInternalImport`.

### Menjalankan dan menguji

Dari folder modul `03-nestjs/bagian-4-arsitektur/37-modular-monolith`, Anda dapat menjalankan skrip verifikasi lengkap via PowerShell:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Atau jalankan langkah demi langkah dari dalam `kode/antrerapi-modmon`:

```powershell
cd kode\antrerapi-modmon
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Jika Anda menggunakan bash (Linux/macOS):

```bash
cd kode/antrerapi-modmon
pnpm install --frozen-lockfile && pnpm run build && pnpm run typecheck && pnpm test
```

Hasil yang diharapkan saat seluruh build, typecheck, dan test lulus:

```text
> antrerapi-modmon@0.1.0 build ...\antrerapi-modmon
> tsc -p tsconfig.build.json

> antrerapi-modmon@0.1.0 typecheck ...\antrerapi-modmon
> tsc --noEmit

> antrerapi-modmon@0.1.0 test ...\antrerapi-modmon
> vitest run

 RUN  v5.1.2 .../antrerapi-modmon

 ✓ test/modmon.spec.ts (2 tests)
   ✓ Modul 37 · Modular Monolith Boundaries (2)
     ✓ mengizinkan komunikasi antarmodul lewat public barrel index.ts

 Test Files  1 passed (1)
      Tests  2 passed (2)

LULUS antrerapi-modmon
```

## Konvensi & best practice production

Tim backend NestJS yang menjaga modular monolith tetap sehat di production biasanya menerapkan standar berikut:

1. **Satu pintu masuk `index.ts` per modul:** Ekspor hanya public facade/API, DTO kontrak lintas modul, dan definisi event. Jangan pernah mengekspor entity ORM, store internal, atau repository dari `index.ts`.
2. **Blokir akses `internal/` dan `deep import` di CI:** Konfigurasikan `dependency-cruiser` untuk menolak impor yang menyentuh `*/internal/*` maupun impor yang melewati `index.ts` milik modul lain. Jalankan pemeriksaan ini sebagai langkah wajib di GitHub Actions sebelum PR boleh di-merge.
3. **Larang `forwardRef()` di seluruh codebase:** Masukkan aturan ESLint atau review checklist yang menolak `forwardRef()`. Jika muncul kebutuhan dua arah antarmodul, selesaikan dengan membalik arah dependensi, mengekstrak modul shared kontrak yang sangat tipis, atau memancarkan event asinkron.
4. **Pisahkan kepemilikan tabel dan schema database per modul:** Jangan biarkan dua modul menulis atau melakukan `JOIN` ke tabel yang sama. Bila sebuah modul butuh membaca ringkasan data modul lain dalam jumlah besar untuk dashboard, bangun read model tersendiri dari event.
5. **Jaga kontrak publik tetap kecil dan berorientasi use case:** Hindari membuat method publik generik seperti `getRawSubscriptionRecord()` di `BillingPublicApi` karena hal itu hanya memindahkan model internal keluar. Gunakan method berbasis niat bisnis seperti `canCreateBooking(tenantId)` atau `reserveQuota(tenantId, bookingId)`.

> [!IMPORTANT]
> **Di production:** Pasang `npx dependency-cruiser src --config .dependency-cruiser.cjs` di pipeline CI bersama `pnpm run typecheck` dan `pnpm test`, larang penggunaan `forwardRef()` di NestJS module, serta pisahkan kepemilikan tabel/schema PostgreSQL per bounded context agar ekstraksi modul ke microservice tetap aman dan terprediksi.

## Kesalahan umum (anti-pattern)

Berikut empat kesalahan yang paling sering merusak batas modular monolith di proyek NestJS:

### 1. Mengimpor langsung file di dalam folder `internal/` modul lain

```typescript
// Contoh anti-pattern (tidak untuk dijalankan)
// File: src/modules/booking/booking.facade.ts (salah)
import { InternalBillingStore } from '../billing/internal/billing.store.js';

export class BookingFacade {
  private readonly store = new InternalBillingStore();

  createBooking(tenantId: string) {
    const { used, limit } = this.store.getUsage(tenantId);
    // ...
  }
}
```

Akibatnya: Batas modul bocor total. `BookingFacade` terikat langsung ke struktur data dan implementasi `InternalBillingStore` (bahkan membuat instance sendiri di luar DI NestJS). Setiap perubahan skema internal `billing` berpotensi mematahkan `booking`, dan `billing` tidak bisa diekstrak menjadi microservice tanpa merombak kode `booking`.

```typescript
// File: kode/antrerapi-modmon/src/modules/booking/booking.facade.ts (benar)
import { HttpException, Injectable } from '@nestjs/common';
import { BillingPublicApi } from '../billing/index.js';

@Injectable()
export class BookingFacade {
  private readonly billing: BillingPublicApi;

  constructor(billing: BillingPublicApi) {
    this.billing = billing;
  }

  createBooking(tenantId: string, bookingId: string): { bookingId: string; status: string } {
    if (!this.billing.canCreateBooking(tenantId)) {
      throw new HttpException('BR-23: Kuota booking bulanan habis', 402);
    }
    this.billing.recordBookingUsage(tenantId);
    return { bookingId, status: 'CONFIRMED' };
  }
}
```

### 2. Menambal circular dependency dengan `forwardRef()`

```typescript
// Contoh anti-pattern (tidak untuk dijalankan)
// File: src/modules/booking/booking.module.ts (salah)
@Module({
  imports: [forwardRef(() => NotificationModule)],
  providers: [BookingFacade],
})
export class BookingModule {}

// File: src/modules/notification/notification.module.ts (salah)
@Module({
  imports: [forwardRef(() => BookingModule)],
  providers: [NotificationService],
})
export class NotificationModule {}
```

Akibatnya: Dua modul terkunci dalam pelukan erat dua arah. Unit test satu modul tidak lagi independen, urutan inisialisasi DI menjadi rapuh, dan secara arsitektural Anda sebenarnya sudah menggabungkan `Booking` dan `Notification` menjadi satu gumpalan yang tidak terpisahkan.

```typescript
// Contoh perbaikan: putus siklus dengan event bus satu arah
// File: src/modules/booking/booking-confirmed.event.ts (benar)
export interface BookingConfirmedEvent {
  readonly bookingId: string;
  readonly tenantId: string;
  readonly customerPhone: string;
}

// NotificationModule cukup mendengarkan 'booking.confirmed' lewat EventEmitter2
// tanpa mengimpor BookingModule sama sekali.
```

> [!WARNING]
> **Jebakan:** Mengimpor langsung `../billing/internal/billing.store.js` atau menambal siklus dengan `forwardRef()` karena "butuh cepat satu field" terasa tidak berbahaya di awal, tetapi secara perlahan menghancurkan seluruh batas modular monolith. Saat `billing` atau `notification` harus dipisah menjadi service terpisah, biaya refactor-nya melonjak berkali-kali lipat.

### 3. Mengekspor ulang seluruh isi modul dari `index.ts` (*wildcard re-export*)

```typescript
// Contoh anti-pattern (tidak untuk dijalankan)
// File: src/modules/billing/index.ts (salah)
export * from './internal/billing.store.js';
export * from './internal/billing.entity.js';
export * from './billing.public-api.js';
```

Akibatnya: Barrel `index.ts` kehilangan fungsinya sebagai pagar enkapsulasi. Meskipun semua impor dari luar secara teknis melewati `index.ts` dan lolos pemeriksaan path `/internal/`, seluruh class internal, entity database, dan repository tetap bocor ke seluruh aplikasi.

```typescript
// File: kode/antrerapi-modmon/src/modules/booking/index.ts (benar)
export { BookingFacade } from './booking.facade.js';
```

Hanya ekspor kontrak publik yang memang dirancang stabil untuk dikonsumsi modul lain.

### 4. Berbagi tabel database dan melakukan `JOIN` lintas modul

```sql
-- Contoh anti-pattern (tidak untuk dijalankan)
-- Query di dalam modul booking langsung membaca tabel milik billing
SELECT b.id, b.status, s.plan_tier
FROM bookings b
JOIN subscriptions s ON s.tenant_id = b.tenant_id
WHERE b.tenant_id = $1;
```

Akibatnya: Isolasi kode TypeScript menjadi ilusi belaka. Tim `billing` tidak dapat mengubah skema tabel `subscriptions` secara mandiri, dan modul `booking` tidak akan bisa berjalan bila database `billing` dipisah ke instance tersendiri. Sebagai gantinya, modul `booking` harus menanyakan status/kelayakan lewat `BillingPublicApi` atau membaca proyeksi lokal yang disinkronkan via domain event.

## Di dunia nyata

Pada sistem SaaS seperti **AntreRapi (PT Antre Rapi Nusantara)**, tim produk sering mengubah paket langganan dan aturan kuota—misalnya perubahan batas booking bulanan pada plan Free (`BR-23`), penambahan kuota pesan WhatsApp untuk plan Pro, atau mekanisme *grace period* saat pembayaran gagal.

Dengan struktur modular monolith:

- Tim yang mengerjakan modul `booking` fokus pada ketersediaan slot, pencegahan double-booking, dan status check-in pelanggan tanpa perlu tahu apakah `billing` menghitung kuota dari tabel `subscriptions`, counter Redis, atau hitungan invoice bulanan. Mereka cukup memanggil `BillingPublicApi.canCreateBooking(tenantId)` dan `BillingPublicApi.recordBookingUsage(tenantId)` dari `../billing/index.js`.
- Ketika volume notifikasi WhatsApp dan proses dunning tagihan melonjak pada Milestone M3, `BillingModule` dan `NotificationModule` dapat diekstrak menjadi `billing-service` dan `notification-service` di atas transport NATS (Modul 39). Karena modul lain sudah terbiasa berkomunikasi hanya melalui kontrak publik dan event asinkron—serta tidak pernah menyentuh `internal/` maupun tabel milik `billing`—proses ekstraksi cukup mengganti implementasi di balik `BillingPublicApi` menjadi pemanggil client NATS atau outbox publisher, sementara kode domain `booking` nyaris tidak tersentuh.

## Latihan

Seluruh latihan di bawah ini dilengkapi solusi referensi di folder `solusi/latihan-1` hingga `solusi/latihan-4` yang dapat dijalankan langsung dengan `node --test`.

1. **[Dasar]** Periksa dan kembangkan fungsi penjaga impor pada [`solusi/latihan-1/public-barrel-guard.test.ts`](solusi/latihan-1/public-barrel-guard.test.ts) (`public-barrel-guard.test.ts`) agar dapat membedakan impor yang sah ke `../billing/index.js` dengan impor terlarang ke `../billing/internal/store.js` maupun variasi path relatif lain.
   - *Kriteria selesai:* Perintah `node --test .\public-barrel-guard.test.ts` di dalam `solusi/latihan-1` lulus 100%, dan kasus uji menolak seluruh path lintas modul yang mengandung `/internal/`.

2. **[Menengah]** Implementasikan detektor siklus ketergantungan berbasis *Depth-First Search* (DFS) pada [`solusi/latihan-2/cycle-detector.test.ts`](solusi/latihan-2/cycle-detector.test.ts) (`cycle-detector.test.ts`) untuk membedakan graf modul asiklik (`booking -> billing`) dari graf siklik (`booking -> billing -> booking`), termasuk siklus tiga modul (`A -> B -> C -> A`).
   - *Kriteria selesai:* Perintah `node --test .\cycle-detector.test.ts` di dalam `solusi/latihan-2` lulus dan mendeteksi siklus langsung maupun siklus tidak langsung tanpa infinite loop.

3. **[Menengah]** Rancang pemutus ketergantungan dua arah antara modul `booking` dan `notification` menggunakan event bus internal pada [`solusi/latihan-3/module-event-bus.test.ts`](solusi/latihan-3/module-event-bus.test.ts) (`module-event-bus.test.ts`) agar `booking` cukup memancarkan event `booking.confirmed` tanpa mengimpor `notification`.
   - *Kriteria selesai:* Perintah `node --test .\module-event-bus.test.ts` di dalam `solusi/latihan-3` lulus dan listener `notification` menerima payload event saat `booking.confirmed` dipancarkan.

4. **[Tantangan]** Bangun validator kepemilikan tabel pada [`solusi/latihan-4/schema-ownership-check.test.ts`](solusi/latihan-4/schema-ownership-check.test.ts) (`schema-ownership-check.test.ts`) yang memetakan setiap tabel (`bookings`, `invoices`, `subscriptions`) ke modul pemiliknya dan menolak akses lintas modul. Kembangkan juga agar menerima daftar query SQL atau nama tabel dari konfigurasi modul untuk diaudit otomatis.
   - *Kriteria selesai:* Perintah `node --test .\schema-ownership-check.test.ts` di dalam `solusi/latihan-4` lulus, mengizinkan `booking` membaca `bookings`, dan menolak `booking` mengakses `invoices` atau `subscriptions`.

## Ringkasan

- **Modular monolith** memberi batas arsitektur seketat microservices di dalam satu unit deployment, menghindari biaya operasional dan kompleksitas jaringan microservices prematur.
- **Decorator `@Module({ exports })` di NestJS tidak mencegah impor statis TypeScript:** modul wajib memakai pola **public barrel (`index.ts`) + folder `internal/`** agar batas modul eksplisit.
- **Penegakan otomatis di CI wajib ada:** jalankan `dependency-cruiser` (dan/atau test batas modul) agar setiap impor liar ke `internal/` milik modul lain atau siklus impor langsung gagal sebelum di-merge.
- **Jangan menambal siklus dengan `forwardRef()`:** putus circular dependency dengan membalik arah ketergantungan ke kontrak bersama atau memancarkan domain event asinkron melalui `EventEmitter2`.
- **Satu tabel hanya milik satu modul:** larang `JOIN` lintas bounded context pada level database agar modul seperti `billing` dan `notification` siap diekstrak menjadi service terpisah tanpa rewrite logika bisnis.

## Referensi resmi

- [NestJS Documentation · Modules](https://docs.nestjs.com/modules)
- [NestJS Documentation · Circular Dependency](https://docs.nestjs.com/fundamentals/circular-dependency)
- [NestJS Documentation · Events (EventEmitter2)](https://docs.nestjs.com/techniques/events)
- [TypeScript Handbook · Modules](https://www.typescriptlang.org/docs/handbook/modules/introduction.html)
- [dependency-cruiser Documentation (GitHub)](https://github.com/sverweij/dependency-cruiser)

## Checkpoint capstone

Terapkan konsep modular monolith ini ke [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md):

- [ ] Setiap bounded context (`Tenancy`, `Identity`, `Catalog`, `Scheduling`, `Booking`, `Customer`, `Billing`, `Notification`) memiliki kontrak publik eksplisit lewat `index.ts` dan menyembunyikan repository, store, serta entity internal di dalam folder `internal/`.
- [ ] Aturan `dependency-cruiser` terpasang dan gagal di CI bila ada modul yang mengimpor file di dalam `internal/` milik modul lain atau membentuk circular dependency.
- [ ] Komunikasi balik antarmodul (misalnya dari `Booking` ke `Notification` atau `Analytics`) berjalan melalui domain event tanpa `forwardRef()`.
- [ ] Tidak ada query Prisma atau SQL lintas kepemilikan tabel antarmodul yang menghalangi ekstraksi `billing-service` dan `notification-service` di Modul 39.

---

← [36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [38 · CQRS & event sourcing](../38-cqrs-dan-event-sourcing/README.md) →
