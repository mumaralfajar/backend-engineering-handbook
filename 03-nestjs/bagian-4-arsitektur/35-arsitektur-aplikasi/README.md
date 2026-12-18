# Modul 35 · Arsitektur aplikasi

> **Track:** NestJS (TypeScript) · **Bagian IV:** Arsitektur · **Level:** Menengah-Lanjut · **Estimasi:** ±7 jam
>
> **Prasyarat:** [Bagian II · Fondasi framework (Modul 17–25)](../../bagian-2-fondasi-framework/README.md) dan [Modul 34 · File, dokumen & notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md)

Di fase awal pengembangan **AntreRapi (PT Antre Rapi Nusantara)**, menaruh logika validasi, perhitungan uang muka (DP), query Prisma, dan panggilan API Midtrans di dalam satu service NestJS terasa cepat. Namun begitu modul Booking dan Billing berkembang—dengan aturan uang rupiah berbasis integer/bigint (`BR-30`), integrasi gateway pembayaran eksternal, notifikasi WhatsApp, serta kebutuhan unit test yang cepat tanpa database—ketergantungan langsung ke framework dan vendor mulai memperlambat tim setiap kali ada perubahan.

Modul ini membahas empat gaya arsitektur utama—Layered Architecture, [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (Ports & Adapters), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice)—beserta alasan memilih gaya yang berbeda untuk tiap modul di AntreRapi. Anda juga akan membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk mengisolasi model domain dari format eksternal Midtrans (`"56000.00"` vs `56000n`), menerapkan prinsip [SOLID](../../../05-lampiran/glosarium.md#solid) lewat token provider NestJS, dan mendokumentasikan keputusan desain melalui Architecture Decision Record ([ADR](../../../05-lampiran/glosarium.md#adr)).

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membandingkan Layered Architecture, [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) berdasarkan kompleksitas domain, kecepatan iterasi, dan biaya pemeliharaan.
2. Menerapkan Dependency Inversion dari prinsip [SOLID](../../../05-lampiran/glosarium.md#solid) di NestJS 12 menggunakan token provider `Symbol` agar use case inti bebas dari import `@nestjs/common`, Prisma, maupun Express.
3. Membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (`MidtransAclAdapter`) untuk menerjemahkan nominal rupiah `bigint` (`BR-30`) ke format string dua desimal `"56000.00"` dan sebaliknya tanpa mencemari logika domain.
4. Memilih pemisahan Port/Adapter untuk modul berdomain padat (Booking, Billing) dan Vertical Slice untuk modul CRUD sederhana (Catalog layanan, Cuti staf) tanpa terjebak over-engineering.
5. Mendokumentasikan batas arsitektur dan aturan ketergantungan antarmodul melalui [ADR](../../../05-lampiran/glosarium.md#adr) serta memverifikasinya lewat fitness check otomatis.

## Konsep

### Masalah yang diselesaikan

Saat aplikasi backend NestJS masih terdiri atas beberapa endpoint CRUD, struktur default `controller` -> `service` -> `repository` bekerja dengan baik. Masalah muncul ketika AntreRapi memasuki skala multi-tenant dengan puluhan aturan bisnis yang saling terkait. Ada empat gejala klasik yang sering terjadi di codebase yang dibiarkan tumbuh tanpa batas arsitektur yang jelas:

1. **Use case bisnis terikat ke HTTP dan ORM.** Ketika `BookingService` mengimpor `PrismaService` dan membaca tipe request HTTP secara langsung, Anda tidak bisa menguji perhitungan DP atau transisi status booking tanpa menyalakan container NestJS atau database nyata. Waktu eksekusi test membengkak dari milidetik menjadi puluhan detik.
2. **Model domain tercemar format vendor pihak ketiga.** Simulator Midtrans mengirim dan menerima nominal dalam bentuk string dua desimal seperti `"56000.00"` pada field `gross_amount`, sedangkan aturan bisnis `BR-30` di AntreRapi mewajibkan perhitungan uang internal memakai rupiah utuh (`bigint` atau integer minor unit) tanpa floating-point. Jika format `"56000.00"` atau struktur payload Midtrans bocor ke dalam entity atau use case, setiap perubahan API vendor memaksa tim mengubah logika inti bisnis.
3. **Biaya ganti teknologi yang mahal.** Jika suatu saat AntreRapi perlu mendukung Xendit selain Midtrans untuk tenant tertentu, atau berpindah dari in-memory/Prisma ke repository lain, kode yang menyambungkan vendor langsung ke use case memaksa pengubahan di puluhan file.
4. **Over-engineering seragam di seluruh modul.** Sebaliknya, memaksa modul master data sederhana seperti daftar layanan potong rambut atau pengajuan cuti memakai lima lapis abstraksi (DTO -> UseCase -> DomainEntity -> RepositoryPort -> PrismaAdapter) hanya memperlambat tim karena setiap field baru harus disentuh di lima file berbeda.

> [!NOTE]
> Lab di folder `kode/` sengaja memakai adapter simulasi offline (`InMemoryBookingRepository` dan `MidtransAclAdapter` yang mengembalikan ID transaksi deterministik `INV-${orderId}-A1`) agar seluruh konsep Ports & Adapters dan ACL dapat dijalankan dan diuji tanpa PostgreSQL, Redis, atau koneksi internet. Di production AntreRapi, port yang sama di-bind ke adapter Prisma 7/PostgreSQL dan HTTP client Midtrans/Xendit sungguhan.

### Layered Architecture: titik awal dan batasannya

**Layered Architecture** membagi aplikasi secara horizontal berdasarkan peran teknis: Presentation Layer (Controller HTTP, Guard, Pipe), Business/Application Layer (Service), dan Data Access Layer (Repository/Prisma). Ketergantungan mengalir dari atas ke bawah: Controller memanggil Service, dan Service memanggil Repository.

Pendekatan ini menjadi titik awal default di hampir semua proyek NestJS karena mudah dipahami developer baru dan selaras dengan generator CLI NestJS (`nest g resource`). Namun seiring bertambahnya fitur, Layered Architecture memiliki tiga kelemahan struktural:

- **Ketergantungan mengarah ke database, bukan ke domain.** Karena Service berada di atas Data Access Layer dan langsung memanggil `PrismaClient` atau model tabel, perubahan skema kolom database atau tipe relasi Prisma sering merembet ke logika bisnis hingga ke respons Controller.
- **Layanan menjadi "god service".** Satu `BookingService` lama-kelamaan menampung validasi input, aturan diskon, pemanggilan gateway pembayaran, pengiriman notifikasi WhatsApp, dan query laporan sekaligus.
- **Sulitnya isolasi fitur.** Menambah satu fitur baru sering mengharuskan developer membuka file di tiga atau empat folder lapisan yang berbeda, sementara batas antarfitur di dalam satu lapisan menjadi kabur.
- **Risiko circular dependency antar-service.** Ketika `BookingService` memanggil `BillingService` dan `BillingService` suatu saat butuh membaca status booking dari `BookingService`, pola Layered yang saling mengimpor service konkret memaksa tim memakai `forwardRef()` di NestJS—sebuah sinyal kuat bahwa batas modul belum terisolasi dengan baik.

Oleh karena itu, Layered Architecture cocok untuk prototipe awal atau modul yang alurnya memang linier, tetapi tidak cukup kuat untuk melindungi domain inti seperti Booking dan Billing di AntreRapi. Transaksi bisnis yang melibatkan uang muka, pembatalan, dan sinkronisasi status ke gateway pembayaran membutuhkan batas kontrak yang lebih tegas agar perubahan di satu sisi tidak merusak sisi lainnya.

### Clean Architecture dan Dependency Rule

**Clean Architecture** membalik arah ketergantungan pada Layered Architecture. Alih-alih menempatkan database di dasar piramida, Clean Architecture menempatkan **Entities** (aturan bisnis paling stabil) dan **Use Cases** (orkestrasi skenario aplikasi) di lingkaran terdalam, sementara **Interface Adapters** (Controller, Presenter, Gateway Adapter) serta **Frameworks & Drivers** (NestJS, Express, Prisma, PostgreSQL) berada di lingkaran terluar.

Aturan tunggal yang mengikat seluruh lingkaran tersebut disebut **Dependency Rule**: kode di lingkaran dalam tidak boleh mengetahui atau mengimpor apa pun dari lingkaran luar. Use case tidak boleh tahu apakah ia dipanggil dari REST controller NestJS, GraphQL resolver, atau CLI worker BullMQ. Ia juga tidak boleh tahu apakah data disimpan di PostgreSQL, MongoDB, atau `Map` di memori.

Di TypeScript dan NestJS, penerapan Dependency Rule memiliki dua detail teknis krusial. Pertama, pada bahasa seperti C# atau Java, `interface` tetap ada di metadata runtime atau dapat di-resolve oleh container DI secara langsung. Di TypeScript, `interface` adalah kontrak waktu kompilasi yang **dihapus total saat di-compile menjadi JavaScript**. Akibatnya, Anda tidak bisa menulis `@Inject(BookingRepositoryPort)` jika `BookingRepositoryPort` hanyalah TypeScript `interface`. NestJS membutuhkan **token runtime**—berupa `Symbol` atau string konstan—yang dipasangkan lewat custom provider `{ provide: BOOKING_REPO_PORT, useClass: InMemoryBookingRepository }`.

Kedua, **batas pemetaan tipe data di pintu masuk (DTO boundary)**. Payload JSON HTTP yang masuk ke NestJS di-parse oleh `JSON.parse`, yang secara standar mengubah angka menjadi tipe `number` JavaScript (bukan `bigint`). Karena itu, `ArchController` menerima `{ id: string; tenantId: string; amountIdr: number }` dari body HTTP lalu mengonversinya menjadi `BigInt(body.amountIdr)` tepat sebelum memanggil `CreateBookingUseCase.execute(...)`. Dengan cara ini, aturan `BR-30` di dalam inti aplikasi tetap murni bekerja dengan `bigint` tanpa perlu tahu apakah input awalnya berasal dari HTTP JSON, message queue, atau CLI.

Selain itu, compiler TypeScript (`tsc`) tidak secara otomatis menolak import yang melanggar Dependency Rule (misalnya jika `booking.usecase.ts` mengimpor `PrismaClient` secara langsung). Di proyek production, tim menegakkan aturan batas ini lewat linter arsitektur seperti `dependency-cruiser` atau aturan ESLint `boundaries` di pipeline CI agar pelanggaran arah ketergantungan langsung gagal saat build.

### Hexagonal Architecture (Ports & Adapters)

**Hexagonal Architecture** (sering disebut **Ports & Adapters**) memandang aplikasi sebagai sebuah inti (hexagon) yang dikelilingi oleh dunia luar. Tidak ada perbedaan hierarki "atas-bawah" antara HTTP dan database; keduanya hanyalah pihak luar yang berkomunikasi dengan inti aplikasi melalui kontrak bernama **Port**, yang diterjemahkan oleh **Adapter**.

Ada dua jenis port dan adapter:

- **Inbound (Driving) Port & Adapter:** Pihak luar yang memicu aplikasi agar melakukan sesuatu. Contohnya `ArchController` (HTTP REST adapter) yang menerima request `POST /v1/arch/bookings` lalu memanggil `CreateBookingUseCase`. Di masa depan, consumer antrean BullMQ atau handler webhook juga berperan sebagai inbound adapter yang memanggil use case yang sama.
- **Outbound (Driven) Port & Adapter:** Kontrak yang didefinisikan oleh inti aplikasi untuk meminta layanan dari dunia luar—misalnya menyimpan booking (`BookingRepositoryPort`) atau menagih DP (`PaymentGatewayPort`). Implementasi konkretnya (`InMemoryBookingRepository`, `PrismaBookingAdapter`, atau `MidtransAclAdapter`) berada di luar inti sebagai outbound adapter.

```mermaid
flowchart LR
    CTRL["ArchController (Inbound HTTP Adapter)"] --> UC["CreateBookingUseCase (Application Core)"]
    UC --> PORT1["BookingRepositoryPort (Outbound Port)"]
    UC --> PORT2["PaymentGatewayPort (Outbound Port)"]
    PORT1 -.->|"DI Token BOOKING_REPO_PORT"| REPO["InMemoryBookingRepository / Prisma"]
    PORT2 -.->|"DI Token PAYMENT_GATEWAY_PORT"| MID["MidtransAclAdapter (ACL BR-30)"]
```

Perhatikan bagaimana kontrak port dan implementasinya disusun di `kode/antrerapi-arch/src/booking.ports.ts`:

```typescript
// File: src/booking.ports.ts
export const BOOKING_REPO_PORT = Symbol('BOOKING_REPO_PORT');
export const PAYMENT_GATEWAY_PORT = Symbol('PAYMENT_GATEWAY_PORT');

export interface BookingRecord {
  id: string;
  tenantId: string;
  amountIdr: bigint;
  status: 'PENDING_DP' | 'CONFIRMED';
  gatewayOrderId?: string;
}

export interface BookingRepositoryPort {
  save(booking: BookingRecord): Promise<void>;
  findById(id: string): Promise<BookingRecord | null>;
}

export interface PaymentGatewayPort {
  chargeDp(orderId: string, amountIdr: bigint): Promise<{ externalOrderId: string; rawGrossAmount: string }>;
}
```

Dengan kontrak di atas, `CreateBookingUseCase` di `src/booking.usecase.ts` sama sekali tidak mengimpor `@nestjs/common`, Express, ataupun library database. Ia hanya mengimpor tipe dari `./booking.ports.js` dengan `import type`:

```typescript
// File: src/booking.usecase.ts
import type { BookingRecord, BookingRepositoryPort, PaymentGatewayPort } from './booking.ports.js';

export class CreateBookingUseCase {
  private readonly repo: BookingRepositoryPort;
  private readonly gateway: PaymentGatewayPort;

  constructor(repo: BookingRepositoryPort, gateway: PaymentGatewayPort) {
    this.repo = repo;
    this.gateway = gateway;
  }

  async execute(input: { id: string; tenantId: string; amountIdr: bigint }): Promise<{
    bookingId: string;
    status: string;
    externalOrderId: string;
    rawGrossAmount: string;
  }> {
    const record: BookingRecord = {
      id: input.id,
      tenantId: input.tenantId,
      amountIdr: input.amountIdr,
      status: 'PENDING_DP',
    };
    const charge = await this.gateway.chargeDp(input.id, input.amountIdr);
    await this.repo.save({ ...record, gatewayOrderId: charge.externalOrderId });
    return {
      bookingId: input.id,
      status: record.status,
      externalOrderId: charge.externalOrderId,
      rawGrossAmount: charge.rawGrossAmount,
    };
  }
}
```

Keuntungan praktis dari struktur ini langsung terasa saat menulis test: Anda cukup memberikan fake atau in-memory adapter ke constructor `CreateBookingUseCase` untuk memverifikasi seluruh alur bisnis dalam hitungan milidetik. Berbeda dengan mock library yang sering menuntut penulisan ekspektasi pemanggilan method secara kaku dan rapuh saat implementasi internal berubah, in-memory adapter seperti `InMemoryBookingRepository` mempertahankan perilaku penyimpanan nyata (`save` diikuti `findById`) sehingga test memverifikasi hasil akhir state, bukan detail urutan panggilan internal.

Ketika tim ingin mendukung multi-provider payment—misalnya sebagian tenant AntreRapi memakai Midtrans dan sebagian lainnya memakai Xendit—atau mengganti `InMemoryBookingRepository` ke `PrismaBookingAdapter`, file `booking.usecase.ts` tidak perlu disentuh sama sekali. Anda cukup menambahkan adapter baru yang mengimplementasikan `PaymentGatewayPort` atau `BookingRepositoryPort`, lalu menukar binding token `PAYMENT_GATEWAY_PORT` dan `BOOKING_REPO_PORT` di level modul NestJS.

### Vertical Slice Architecture untuk modul CRUD

Jika Hexagonal Architecture sangat kuat untuk domain kompleks, apakah seluruh modul AntreRapi harus memakainya? Jawabannya tidak. Untuk fitur CRUD sederhana seperti mengelola daftar layanan salon (`services`) atau pengajuan cuti staf, membuat interface port, token `Symbol`, DTO terpisah, dan adapter terpisah sering kali menghasilkan boilerplate yang memperlambat pengiriman fitur.

**Vertical Slice Architecture** memecah kode bukan berdasarkan lapisan teknis (`controllers/`, `services/`, `repositories/`), melainkan berdasarkan **fitur atau skenario bisnis** (slice). Setiap slice berdiri sendiri dan berisi validasi input (misalnya schema Zod), handler logika, dan akses data untuk satu aksi tertentu—misalnya `create-service.slice.ts` atau `list-services.slice.ts`.

Perbandingan keempat gaya arsitektur di AntreRapi dapat dirangkum dalam tabel berikut:

| Gaya arsitektur | Fokus pengorganisasian | Kelebihan utama | Kelemahan / risiko | Cocok untuk modul AntreRapi |
|---|---|---|---|---|
| **Layered** | Lapisan teknis horizontal (Controller, Service, Repo) | Cepat dipahami, cocok dengan struktur default NestJS | Rentan menjadi god service dan bocor ke detail ORM | Prototipe awal yang masih sederhana |
| **Clean Architecture** | Lingkaran konsentris dengan Dependency Rule ke dalam | Domain terisolasi total dari framework dan DB | Banyak lapisan pemetaan DTO jika diterapkan kaku | Referensi prinsip isolasi domain inti |
| **Hexagonal (Ports & Adapters)** | Inti bisnis berkomunikasi lewat Port dan Adapter eksternal | Mudah diuji tanpa DB/HTTP, vendor mudah diganti | Butuh definisi Port dan token DI per dependensi eksternal | **Booking** dan **Billing** (aturan padat + gateway luar) |
| **Vertical Slice** | Per fitur/use case mandiri (validasi + handler + query) | Perubahan fitur terlokalisasi di satu tempat, minim boilerplate | Risiko duplikasi query/logika jika aturan bisnis sangat kompleks | **Catalog / Layanan** dan **Cuti staf** (CRUD ringkas) |

Prinsip kuncinya adalah **arsitektur tidak harus seragam di satu aplikasi**. Selama batas antarmodul jelas, AntreRapi dapat menjalankan Hexagonal Architecture di modul Booking/Billing dan Vertical Slice di modul Catalog/Layanan secara berdampingan.

### Anti-Corruption Layer (ACL) dan aturan uang BR-30

Saat berintegrasi dengan sistem eksternal seperti Midtrans atau WhatsApp Business API, risiko terbesar bukan sekadar kegagalan jaringan, melainkan **pencemaran model domain**. Midtrans memakai nama field seperti `gross_amount`, `order_id`, dan `transaction_status` dengan nilai string `"56000.00"` (dua angka desimal). Sementara itu, aturan bisnis `BR-30` di AntreRapi menetapkan bahwa seluruh perhitungan nominal uang rupiah di dalam sistem wajib memakai integer atau `bigint` rupiah utuh agar tidak pernah terkena galat presisi floating-point (seperti `0.1 + 0.2 === 0.30000000000000004` di JavaScript `number`).

**Anti-Corruption Layer (ACL)** adalah adapter khusus di batas terluar yang bertugas menerjemahkan model eksternal ke model domain internal—dan sebaliknya—sehingga istilah, struktur JSON, maupun format tipe data pihak ketiga berhenti di pintu masuk adapter.

Di `kode/antrerapi-arch/src/booking.ports.ts`, peran ini dijalankan oleh `MidtransAclAdapter`:

```typescript
// File: src/booking.ports.ts
export class MidtransAclAdapter implements PaymentGatewayPort {
  static toGatewayAmount(amountIdr: bigint): string {
    return `${amountIdr.toString()}.00`;
  }

  static fromGatewayAmount(rawGrossAmount: string): bigint {
    const [whole] = rawGrossAmount.split('.');
    return BigInt(whole);
  }

  async chargeDp(orderId: string, amountIdr: bigint): Promise<{ externalOrderId: string; rawGrossAmount: string }> {
    const rawGrossAmount = MidtransAclAdapter.toGatewayAmount(amountIdr);
    return {
      externalOrderId: `INV-${orderId}-A1`,
      rawGrossAmount,
    };
  }
}
```

Ada beberapa detail penting yang perlu diperhatikan pada desain ACL di production:

- **Konversi dua arah berada di satu tempat.** `toGatewayAmount(56000n)` menghasilkan `"56000.00"` saat mengirim permintaan ke Midtrans, sedangkan `fromGatewayAmount("56000.00")` mengembalikannya menjadi `56000n` saat menerima webhook notifikasi pembayaran.
- **Validasi ketat dan edge case di batas ACL.** Pada lab minimal di `./kode/`, `fromGatewayAmount` memecah string dengan `rawGrossAmount.split('.')` dan mengonversi bagian bulatnya ke `BigInt`. Di lingkungan production, adapter ACL wajib memvalidasi format string dengan pola ketat (misalnya memastikan formatnya sesuai `/^\d+(\.00)?$/`) sebelum memanggil `BigInt(...)`. Mengapa? Jika suatu saat gateway mengirim nilai desimal non-nol seperti `"56000.50"` akibat salah konfigurasi mata uang, atau string negatif/kosong akibat payload korup, ACL harus langsung menolak di batas luar dengan error domain yang jelas—bukan memotong angka sen secara diam-diam atau melempar `SyntaxError` dari `BigInt` di tengah proses bisnis.
- **Isolasi ID eksternal dan kamus status.** Prefix seperti `INV-${orderId}-A1` atau status spesifik vendor (`settlement`, `capture`, `deny`, `expire`) diterjemahkan di dalam ACL menjadi tipe domain AntreRapi (`PENDING_DP`, `CONFIRMED`). Jika kelak AntreRapi menambah adapter Xendit yang memakai status `PAID` dan `EXPIRED`, perbedaan istilah tersebut tetap terkurung di masing-masing adapter ACL.

### Architecture Decision Record (ADR) dan fitness check

Memilih Hexagonal untuk Booking dan Vertical Slice untuk Catalog adalah keputusan rekayasa yang masuk akal hari ini, tetapi enam bulan kemudian developer baru di tim mungkin bertanya: *"Mengapa modul Layanan tidak punya folder `ports/`, sedangkan modul Booking punya?"* Tanpa catatan tertulis, developer baru cenderung "menyeragamkan" kode secara keliru atau melanggar batas yang sudah disepakati.

**Architecture Decision Record (ADR)** adalah dokumen singkat (biasanya disimpan di `docs/adr/ADR-NNN-judul.md`) yang merekam empat hal:

1. **Konteks:** Masalah bisnis atau teknis yang dihadapi saat keputusan diambil.
2. **Keputusan:** Pilihan arsitektur yang ditetapkan beserta ruang lingkup modulnya.
3. **Konsekuensi:** Trade-off positif dan negatif dari keputusan tersebut (apa yang menjadi lebih mudah dan apa yang menjadi lebih rumit).
4. **Fitness check:** Cara objektif untuk memverifikasi bahwa kode tetap mematuhi keputusan ADR—baik lewat review checklist, aturan `dependency-cruiser` yang menolak import lintas lapisan, maupun unit test pemetaan gaya modul seperti pada Latihan 4.

Sebagai contoh konkret di AntreRapi, ADR untuk pemilihan gaya arsitektur mencatat bahwa `booking` dan `billing` **wajib** memakai `hexagonal` karena keduanya berinteraksi dengan gateway pembayaran eksternal dan mengelola state transaksi finansial (`BR-30`), sedangkan `services` memakai `vertical-slice` karena sifatnya masih CRUD katalog yang berdiri sendiri. Ketika suatu hari modul `services` berkembang menjadi mesin rekomendasi harga dinamis yang terintegrasi ke layanan eksternal, tim tidak langsung merombak struktur secara diam-diam—melainkan menulis ADR baru yang merevisi keputusan sebelumnya beserta alasan teknisnya.

Dengan ADR dan fitness check, arsitektur bukan sekadar diagram di wiki yang usang setelah sebulan, melainkan kontrak hidup yang diverifikasi di setiap pull request.

## Praktik

Pada bagian praktik ini, kita menelusuri proyek nyata `antrerapi-arch` di folder `kode/` langkah demi langkah, dari konfigurasi proyek TypeScript/NestJS hingga pengujian unit dan HTTP.

### Langkah 1 · Memahami struktur proyek antrerapi-arch

Struktur folder di `kode/antrerapi-arch/` sengaja dibuat ramping agar fokus pada wiring Ports & Adapters dan ACL:

```text
kode/
├── README.md
├── uji.ps1
└── antrerapi-arch/
    ├── package.json
    ├── tsconfig.json
    ├── tsconfig.build.json
    ├── vitest.config.ts
    ├── src/
    │   ├── app.module.ts
    │   ├── arch.controller.ts
    │   ├── booking.ports.ts
    │   └── booking.usecase.ts
    └── test/
        └── arch.spec.ts
```

Isi `kode/antrerapi-arch/package.json` mem-pin seluruh versi dependency secara eksplisit untuk NestJS 12, TypeScript 7, Zod 4, dan Vitest 5:

```json
{
  "name": "antrerapi-arch",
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

Perhatikan `"type": "module"` pada `package.json` dan `module: "nodenext"` di `tsconfig.json`. Karena proyek memakai ESM native, setiap import relatif di file TypeScript menggunakan ekstensi `.js` (misalnya `'./booking.ports.js'`) sesuai aturan resolusi modul Node.js. Selain itu, `vitest.config.ts` memakai `unplugin-swc` agar decorator metadata NestJS (`emitDecoratorMetadata`) tetap diproses dengan benar saat menjalankan test.

### Langkah 2 · Mendefinisikan port, symbol token, dan adapter ACL

Di `src/booking.ports.ts`, kita mendeklarasikan dua hal secara berdampingan untuk kesederhanaan lab: kontrak port (`BookingRepositoryPort`, `PaymentGatewayPort`), token `Symbol` untuk DI (`BOOKING_REPO_PORT`, `PAYMENT_GATEWAY_PORT`), serta dua adapter konkret (`InMemoryBookingRepository` dan `MidtransAclAdapter`).

```typescript
// File: src/booking.ports.ts
export const BOOKING_REPO_PORT = Symbol('BOOKING_REPO_PORT');
export const PAYMENT_GATEWAY_PORT = Symbol('PAYMENT_GATEWAY_PORT');

export interface BookingRecord {
  id: string;
  tenantId: string;
  amountIdr: bigint;
  status: 'PENDING_DP' | 'CONFIRMED';
  gatewayOrderId?: string;
}

export interface BookingRepositoryPort {
  save(booking: BookingRecord): Promise<void>;
  findById(id: string): Promise<BookingRecord | null>;
}

export interface PaymentGatewayPort {
  chargeDp(orderId: string, amountIdr: bigint): Promise<{ externalOrderId: string; rawGrossAmount: string }>;
}

export class InMemoryBookingRepository implements BookingRepositoryPort {
  private readonly store = new Map<string, BookingRecord>();

  async save(booking: BookingRecord): Promise<void> {
    this.store.set(booking.id, booking);
  }

  async findById(id: string): Promise<BookingRecord | null> {
    return this.store.get(id) ?? null;
  }
}

export class MidtransAclAdapter implements PaymentGatewayPort {
  static toGatewayAmount(amountIdr: bigint): string {
    return `${amountIdr.toString()}.00`;
  }

  static fromGatewayAmount(rawGrossAmount: string): bigint {
    const [whole] = rawGrossAmount.split('.');
    return BigInt(whole);
  }

  async chargeDp(orderId: string, amountIdr: bigint): Promise<{ externalOrderId: string; rawGrossAmount: string }> {
    const rawGrossAmount = MidtransAclAdapter.toGatewayAmount(amountIdr);
    return {
      externalOrderId: `INV-${orderId}-A1`,
      rawGrossAmount,
    };
  }
}
```

Di proyek production yang lebih besar, kontrak port (`BookingRepositoryPort`, `PaymentGatewayPort`, dan token `Symbol`-nya) diletakkan di folder `domain/` atau `application/ports/`, sedangkan adapter konkret (`PrismaBookingAdapter`, `MidtransAclAdapter`) dipisahkan ke folder `infrastructure/adapters/` agar pemisahan fisiknya lebih tegas.

### Langkah 3 · Menulis pure use case tanpa ketergantungan framework

Selanjutnya, `CreateBookingUseCase` di `src/booking.usecase.ts` menerima kedua port lewat constructor biasa—tanpa decorator `@Injectable()` dan tanpa `@Inject(...)`. Mengapa demikian? Karena class use case murni ini tidak perlu bergantung pada container DI NestJS untuk bisa diinstansiasi dan diuji.

```typescript
// File: src/booking.usecase.ts
import type { BookingRecord, BookingRepositoryPort, PaymentGatewayPort } from './booking.ports.js';

export class CreateBookingUseCase {
  private readonly repo: BookingRepositoryPort;
  private readonly gateway: PaymentGatewayPort;

  constructor(repo: BookingRepositoryPort, gateway: PaymentGatewayPort) {
    this.repo = repo;
    this.gateway = gateway;
  }

  async execute(input: { id: string; tenantId: string; amountIdr: bigint }): Promise<{
    bookingId: string;
    status: string;
    externalOrderId: string;
    rawGrossAmount: string;
  }> {
    const record: BookingRecord = {
      id: input.id,
      tenantId: input.tenantId,
      amountIdr: input.amountIdr,
      status: 'PENDING_DP',
    };
    const charge = await this.gateway.chargeDp(input.id, input.amountIdr);
    await this.repo.save({ ...record, gatewayOrderId: charge.externalOrderId });
    return {
      bookingId: input.id,
      status: record.status,
      externalOrderId: charge.externalOrderId,
      rawGrossAmount: charge.rawGrossAmount,
    };
  }
}
```

Urutan operasinya pun jelas: buat `BookingRecord` berstatus `PENDING_DP`, minta `gateway.chargeDp(...)` untuk memproses DP, lalu simpan `record` beserta `gatewayOrderId` ke `repo.save(...)`. Seluruh angka uang di input bertipe `bigint`.

### Langkah 4 · Menghubungkan port dan adapter melalui NestJS DI

Jembatan antara dunia HTTP NestJS dan `CreateBookingUseCase` berada di `src/arch.controller.ts` dan `src/app.module.ts`. Controller bertugas sebagai **inbound adapter** yang mengonversi JSON HTTP (`amountIdr: number`) menjadi `BigInt(body.amountIdr)` sebelum memanggil `this.useCase.execute(...)`.

```typescript
// File: src/arch.controller.ts
import { Body, Controller, Inject, Post } from '@nestjs/common';
import {
  BOOKING_REPO_PORT,
  PAYMENT_GATEWAY_PORT,
  type BookingRepositoryPort,
  type PaymentGatewayPort,
} from './booking.ports.js';
import { CreateBookingUseCase } from './booking.usecase.js';

@Controller('v1/arch')
export class ArchController {
  private readonly useCase: CreateBookingUseCase;

  constructor(
    @Inject(BOOKING_REPO_PORT) repo: BookingRepositoryPort,
    @Inject(PAYMENT_GATEWAY_PORT) gateway: PaymentGatewayPort,
  ) {
    this.useCase = new CreateBookingUseCase(repo, gateway);
  }

  @Post('bookings')
  async create(@Body() body: { id: string; tenantId: string; amountIdr: number }) {
    return this.useCase.execute({
      id: body.id,
      tenantId: body.tenantId,
      amountIdr: BigInt(body.amountIdr),
    });
  }
}
```

Lalu di `src/app.module.ts`, NestJS DI mengikat token `BOOKING_REPO_PORT` ke `InMemoryBookingRepository` dan `PAYMENT_GATEWAY_PORT` ke `MidtransAclAdapter`:

```typescript
// File: src/app.module.ts
import { Module } from '@nestjs/common';
import { ArchController } from './arch.controller.js';
import {
  BOOKING_REPO_PORT,
  InMemoryBookingRepository,
  MidtransAclAdapter,
  PAYMENT_GATEWAY_PORT,
} from './booking.ports.js';

@Module({
  controllers: [ArchController],
  providers: [
    { provide: BOOKING_REPO_PORT, useClass: InMemoryBookingRepository },
    { provide: PAYMENT_GATEWAY_PORT, useClass: MidtransAclAdapter },
  ],
})
export class AppModule {}
```

Perhatikan betapa bersihnya pemisahan ini: jika Anda ingin menukar implementasi gateway pada environment staging atau test integrasi, Anda cukup mengganti provider `useClass` di `AppModule` atau memanggil `.overrideProvider(PAYMENT_GATEWAY_PORT).useValue(...)` di `Test.createTestingModule(...)` tanpa menyentuh `ArchController` maupun `CreateBookingUseCase`.

### Langkah 5 · Menguji use case murni dan endpoint HTTP

File `test/arch.spec.ts` memverifikasi dua skenario berbeda: pengujian unit murni tanpa server HTTP maupun NestJS container, serta pengujian integrasi endpoint `POST /v1/arch/bookings` melalui `AppModule` dan Supertest.

```typescript
// File: test/arch.spec.ts
import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { InMemoryBookingRepository, MidtransAclAdapter } from '../src/booking.ports.js';
import { CreateBookingUseCase } from '../src/booking.usecase.js';

describe('Modul 35 · Hexagonal Architecture & ACL', () => {
  it('menjalankan CreateBookingUseCase murni tanpa server HTTP', async () => {
    const repo = new InMemoryBookingRepository();
    const acl = new MidtransAclAdapter();
    const uc = new CreateBookingUseCase(repo, acl);

    const res = await uc.execute({ id: 'bk-101', tenantId: 'ten-a', amountIdr: 56000n });
    expect(res.rawGrossAmount).toBe('56000.00');
    expect(MidtransAclAdapter.fromGatewayAmount(res.rawGrossAmount)).toBe(56000n);
    const saved = await repo.findById('bk-101');
    expect(saved?.gatewayOrderId).toBe('INV-bk-101-A1');
  });

  it('menghubungkan port dan adapter via DI NestJS di HTTP endpoint', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication();
    await app.init();

    const res = await request(app.getHttpServer())
      .post('/v1/arch/bookings')
      .send({ id: 'bk-202', tenantId: 'ten-b', amountIdr: 150000 })
      .expect(201);

    expect(res.body.rawGrossAmount).toBe('150000.00');
    await app.close();
  }, 15_000);
});
```

### Menjalankan dan menguji

Dari folder `03-nestjs/bagian-4-arsitektur/35-arsitektur-aplikasi/`, Anda dapat menjalankan skrip verifikasi lengkap (`pnpm install --frozen-lockfile`, `build`, `typecheck`, dan `test`) dengan satu perintah PowerShell:

```powershell
pwsh -NoProfile -File kode\uji.ps1
```

Atau jalankan langkah demi langkah di dalam `kode\antrerapi-arch\`:

```powershell
cd kode\antrerapi-arch
pnpm install --frozen-lockfile
pnpm run build
pnpm run typecheck
pnpm test
```

Hasil yang diharapkan:

```text
> antrerapi-arch@0.1.0 build C:\...\35-arsitektur-aplikasi\kode\antrerapi-arch
> tsc -p tsconfig.build.json

> antrerapi-arch@0.1.0 typecheck C:\...\35-arsitektur-aplikasi\kode\antrerapi-arch
> tsc --noEmit

> antrerapi-arch@0.1.0 test C:\...\35-arsitektur-aplikasi\kode\antrerapi-arch
> vitest run

 ✓ test/arch.spec.ts (2 tests) 1070ms
   ✓ Modul 35 · Hexagonal Architecture & ACL (2)
     ✓ menghubungkan port dan adapter via DI NestJS di HTTP endpoint 1066ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
```

## Konvensi & best practice production

> [!IMPORTANT]
> **Di production:** Selalu gunakan token provider `Symbol(...)` atau string konstan di NestJS (`{ provide: PAYMENT_GATEWAY_PORT, useClass: MidtransAclAdapter }`) saat meng-inject interface port. TypeScript `interface` dihapus saat kompilasi ke JavaScript, sehingga NestJS tidak dapat me-resolve dependency hanya dari tipe interface.

1. **Pisahkan dokumen keputusan di `docs/adr/`:** Catat setiap pilihan gaya arsitektur (mengapa Booking & Billing memakai Hexagonal, sementara Catalog/Layanan memakai Vertical Slice) lengkap dengan konsekuensi dan fitness check.
2. **Jaga domain dan use case tetap framework-agnostic:** Minimalkan decorator `@nestjs/common` di inti use case dan entity domain. Biarkan NestJS berperan sebagai composition root (`AppModule`) dan inbound adapter (`Controller`, `Resolver`, `Processor`).
3. **Isolasi seluruh DTO dan kode error pihak ketiga di ACL:** Field seperti `gross_amount`, `fraud_status`, atau payload template WhatsApp hanya boleh hidup di folder adapter ACL. Domain hanya mengenal tipe dan error domain milik AntreRapi sendiri.
4. **Bedakan adapter simulasi dan adapter production:** Jangan pernah mencampur state `InMemoryBookingRepository` ke kode production. Gunakan `NODE_ENV` atau modul konfigurasi terpisah untuk memilih adapter Prisma/PostgreSQL dan client HTTP gateway di environment non-test.
5. **Tegakkan batas ketergantungan secara otomatis di CI:** Karena TypeScript compiler tidak menolak import lintas lapisan yang melanggar Clean/Hexagonal rule, pasang aturan `dependency-cruiser` atau test arsitektur di pipeline CI agar pelanggaran import langsung gagal sebelum merge.

## Kesalahan umum (anti-pattern)

### 1. Mengimpor PrismaClient atau HTTP client langsung di dalam use case

```typescript
// File: src/booking.usecase.ts (salah)
import { PrismaClient } from '@prisma/client';

export class CreateBookingUseCase {
  constructor(private readonly prisma: PrismaClient) {}

  async execute(id: string, amountIdr: bigint) {
    // Logika bisnis terikat langsung ke skema tabel Prisma
    return this.prisma.booking.create({ data: { id, amountIdr } });
  }
}
```

Akibatnya: use case tidak bisa diuji tanpa database PostgreSQL atau mock Prisma yang rapuh, dan perubahan skema tabel langsung memaksa perubahan kode bisnis.

```typescript
// File: src/booking.usecase.ts (benar)
import type { BookingRepositoryPort, PaymentGatewayPort } from './booking.ports.js';

export class CreateBookingUseCase {
  constructor(
    private readonly repo: BookingRepositoryPort,
    private readonly gateway: PaymentGatewayPort,
  ) {}
  // ... bergantung pada kontrak port, bukan implementasi ORM
}
```

### 2. Membocorkan format string atau number floating-point gateway ke domain

```typescript
// File: src/booking.usecase.ts (salah)
export class CreateBookingUseCase {
  calculateDp(totalAmount: number, dpPercent: number): string {
    // Berisiko presisi floating-point dan membocorkan format string Midtrans
    const dp = totalAmount * (dpPercent / 100);
    return dp.toFixed(2);
  }
}
```

Akibatnya: perhitungan pajak, prorata, atau diskon rentan mengalami selisih pembulatan floating-point, dan logika bisnis menjadi terikat pada format string dua desimal milik satu vendor tertentu (`BR-30` dilanggar).

```typescript
// File: src/booking.ports.ts (benar)
export class MidtransAclAdapter implements PaymentGatewayPort {
  static toGatewayAmount(amountIdr: bigint): string {
    return `${amountIdr.toString()}.00`;
  }

  static fromGatewayAmount(rawGrossAmount: string): bigint {
    const [whole] = rawGrossAmount.split('.');
    return BigInt(whole);
  }
  // ...
}
```

### 3. Meng-inject TypeScript interface langsung tanpa token Symbol/string

```typescript
// File: src/arch.controller.ts (salah)
import { Controller } from '@nestjs/common';
import type { BookingRepositoryPort } from './booking.ports.js';

@Controller('v1/arch')
export class ArchController {
  // Interface hilang setelah kompilasi JS; NestJS gagal me-resolve dependency
  constructor(private readonly repo: BookingRepositoryPort) {}
}
```

Akibatnya: NestJS melempar `UnknownDependenciesException` saat bootstrap karena metadata TypeScript untuk `interface` bernilai `Object` atau `undefined` di runtime JavaScript.

```typescript
// File: src/arch.controller.ts (benar)
import { Controller, Inject } from '@nestjs/common';
import { BOOKING_REPO_PORT, type BookingRepositoryPort } from './booking.ports.js';

@Controller('v1/arch')
export class ArchController {
  constructor(@Inject(BOOKING_REPO_PORT) repo: BookingRepositoryPort) {
    // Token Symbol BOOKING_REPO_PORT tetap ada di runtime JavaScript
  }
}
```

### 4. Memaksakan 5 lapisan Clean Architecture untuk CRUD sederhana

```typescript
// File: src/services/create-service.usecase.ts (salah - over-engineering untuk CRUD polos)
// Harus melewati CreateServiceDto -> CreateServiceCommand -> ServicePort -> ServiceRepository -> ServiceMapper
// padahal hanya menyimpan { id, name, durationMin } tanpa aturan bisnis kompleks.
```

Akibatnya: penambahan satu field sederhana seperti `bufferMinutes` memaksa perubahan di lima hingga enam file sekaligus, menurunkan kecepatan tim tanpa memberi manfaat isolasi yang sepadan.

```typescript
// File: solusi/latihan-3/vertical-slice-handler.test.ts (benar - ringkas dalam satu slice)
function createServiceSlice(input: { id: string; name: string; durationMin: number }) {
  if (!input.name || input.durationMin <= 0) throw new Error('Input layanan tidak valid');
  services.set(input.id, { name: input.name, durationMin: input.durationMin });
  return { id: input.id, ...services.get(input.id)! };
}
```

> [!WARNING]
> **Jebakan:** Menyamakan seluruh modul dalam satu proyek dengan satu gaya arsitektur adalah jebakan klasik. Modul yang kaya aturan bisnis dan integrasi eksternal (Booking, Billing) memang butuh Hexagonal + ACL, tetapi memaksa modul master data sederhana memakai pola yang sama hanya menciptakan boilerplate tanpa nilai bisnis.

## Di dunia nyata

Di **AntreRapi (PT Antre Rapi Nusantara)**, pilihan arsitektur dipetakan berdasarkan kompleksitas domain dan volatilitas integrasi masing-masing bounded context:

- **Booking & Billing (`BookingModule`, `BookingPaymentModule`, `BillingModule`):** Memakai **Hexagonal Architecture** dengan **Anti-Corruption Layer**. Modul-modul ini menangani siklus hidup reservasi (`PENDING_DP` -> `CONFIRMED`), pencegahan double-booking, aturan uang `BR-30` (`bigint`), serta integrasi dengan simulator Midtrans/Xendit dan WhatsApp. Dengan memisahkan Port dan Adapter, tim dapat menjalankan ribuan unit test logika bisnis secara offline dalam hitungan detik, sekaligus mempersiapkan ekstraksi `billing-service` dan `notification-service` pada Milestone `M3`.
- **Catalog & Scheduling ringan (`CatalogModule` untuk daftar layanan, cuti staf):** Memakai **Vertical Slice** untuk endpoint CRUD yang langsung memvalidasi input dengan Zod dan menulis ke database tanpa lapisan abstraksi berlebih.
- **Tata kelola tim lewat ADR:** Setiap modul baru wajib merujuk ke dokumen ADR di `docs/adr/` sebelum kode ditulis, sehingga gaya arsitektur tetap konsisten dan dapat diverifikasi oleh `dependency-cruiser` maupun test fitness check.

## Latihan

Kerjakan keempat latihan berjenjang di bawah ini. Setiap solusi referensi tersedia di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` dan dapat dijalankan langsung dengan `node --test`.

1. **[Dasar]** Implementasikan `hexagonal-port.test.ts` (lihat [`solusi/latihan-1/`](solusi/latihan-1/README.md)) yang mendefinisikan `StorePort` dan `CreateBookingUseCase`, lalu uji use case tersebut memakai fake port berbasis `Set<string>` tanpa database maupun server HTTP.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-1\hexagonal-port.test.ts` lulus dengan 1 test passing dan membuktikan `CreateBookingUseCase` tidak mengimpor NestJS maupun library database.
2. **[Menengah]** Bangun `midtrans-acl.test.ts` (lihat [`solusi/latihan-2/`](solusi/latihan-2/README.md)) untuk menguji fungsi konversi dua arah `toMidtransAmount` (`56000n` -> `'56000.00'`) dan `fromMidtransAmount` (`'56000.00'` -> `56000n`) sesuai aturan `BR-30`.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-2\midtrans-acl.test.ts` lulus dan mengonfirmasi konversi bolak-balik `bigint` <-> string dua desimal berjalan tanpa floating-point.
3. **[Menengah]** Buat `vertical-slice-handler.test.ts` (lihat [`solusi/latihan-3/`](solusi/latihan-3/README.md)) yang menggabungkan validasi input (`name` tidak boleh kosong, `durationMin > 0`) dan penyimpanan `Map` untuk fitur CRUD layanan dalam satu slice mandiri.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-3\vertical-slice-handler.test.ts` lulus untuk kasus input valid dan melempar error untuk input tidak valid.
4. **[Tantangan]** Implementasikan `adr-fitness-check.test.ts` (lihat [`solusi/latihan-4/`](solusi/latihan-4/README.md)) untuk memverifikasi peta gaya arsitektur tiap modul AntreRapi (`booking` dan `billing` -> `'hexagonal'`, `services` -> `'vertical-slice'`) sesuai catatan ADR.
   - *Kriteria selesai:* Perintah `node --test .\solusi\latihan-4\adr-fitness-check.test.ts` lulus dan memastikan seluruh modul inti terdaftar pada gaya arsitektur yang tepat.

## Ringkasan

- **Layered Architecture** cocok untuk awal proyek yang sederhana, tetapi rentan mengikat logika bisnis ke ORM dan menghasilkan god service saat kompleksitas bertambah.
- **Clean Architecture & Dependency Rule** menjaga agar ketergantungan selalu mengarah ke dalam (domain & use case), bukan ke framework atau database.
- **Hexagonal Architecture (Ports & Adapters)** memisahkan inti bisnis dari HTTP dan database melalui kontrak **Port**; di NestJS, port berupa TypeScript `interface` wajib dipasangkan dengan token runtime `Symbol` atau string di provider DI.
- **Vertical Slice Architecture** memfokuskan kode per fitur untuk operasi CRUD sederhana agar tim terhindar dari boilerplate berlebihan.
- **Anti-Corruption Layer (ACL)** mengisolasi format eksternal seperti `gross_amount: "56000.00"` milik Midtrans agar aturan uang `BR-30` (`bigint` rupiah utuh) di domain AntreRapi tetap bersih.
- **ADR dan fitness check** mendokumentasikan alasan pemilihan gaya arsitektur per modul sekaligus menjaga batas kode tetap terjaga di CI.

## Referensi resmi

- [NestJS Documentation: Custom Providers](https://docs.nestjs.com/fundamentals/custom-providers)
- [TypeScript Handbook: Type Compatibility & Interfaces](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)
- [Node.js Documentation: Test Runner (`node:test`)](https://nodejs.org/api/test.html)
- [Vitest Documentation: Guide](https://vitest.dev/guide/)
- [Alistair Cockburn: Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/)

## Checkpoint capstone

Terapkan modul ini ke [Capstone SaaS Booking Milestone M3](../../capstone-saas-booking/README.md):

- [ ] Gaya arsitektur tiap modul AntreRapi (Hexagonal untuk `BookingModule` dan `BillingModule`, Vertical Slice untuk modul CRUD sederhana) terdokumentasi di `docs/adr/`.
- [ ] Port dan adapter pada alur Booking & Billing terpisah melalui token `Symbol` DI NestJS sehingga use case inti dapat diuji tanpa HTTP dan tanpa database.
- [ ] Konversi nominal `bigint` <-> string dua desimal (`BR-30`) dan pemetaan payload vendor eksternal terisolasi di dalam adapter ACL.

---

← [34 · File, dokumen & notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md) →
