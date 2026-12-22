# P01 · Filosofi, ekosistem & pasar kerja Indonesia

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Membandingkan tiga backend framework sering terjebak pada sintaks permukaan: anotasi versus atribut, atau decorator versus kurung kurawal. Padahal, perbedaan yang paling menentukan performa tim, biaya operasi, dan risiko insiden production berakar pada filosofi desain, mekanika runtime, dan struktur pasar kerja yang membentuk masing-masing ekosistem.

Modul ini membedah perbandingan antara ASP.NET Core 10 (C# 14, .NET 10), Spring Boot 4.2 (Java 25), dan NestJS 12 (TypeScript 7, Node.js 26). Setiap analisis dikaitkan langsung dengan tiga capstone repository ini: **PT Jati Rekaan Furnitama** (ASP.NET Core), **Bank Kenari (PT Bank Kenari Nusantara)** (Spring Boot), dan **AntreRapi (PT Antre Rapi Nusantara)** (NestJS).

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Membedakan filosofi desain, mekanisme bootstrapping, dan trade-off arsitektural antara ASP.NET Core 10, Spring Boot 4.2, dan NestJS 12 dari kode entrypoint nyata.
2. Menganalisis kebijakan rilis [LTS](../../05-lampiran/glosarium.md#lts), manajemen dependency, opsi kompilasi ringan, dan strategi adapter pada ketiga runtime.
3. Mengidentifikasi miskonsepsi platform yang memicu insiden production, termasuk batas CORS, peran Cloud SQL Auth Proxy, serta perbedaan `InMemory*` stub dan adapter nyata.
4. Memetakan domain industri, tekanan regulasi, kanal rekrutmen, dan kompetensi pembeda engineer senior di Indonesia untuk ketiga stack.
5. Menyusun peta transfer konsep lintas track menggunakan [glosarium](../../05-lampiran/glosarium.md) dan modul perbandingan `P02`–`P09`.

---

## 1. Akar filosofi desain dan konsekuensinya pada arsitektur kode

Keputusan desain di setiap framework—dari cara aplikasi di-boot sampai cara bug di-debug—lahir dari masalah awal yang ingin diselesaikannya.

### ASP.NET Core 10 (C# 14, .NET 10): batteries-included yang terpadu

ASP.NET Core dikurasi langsung oleh Microsoft sebagai platform lintas OS (Windows, Linux, macOS). Server HTTP Kestrel, container [dependency injection](../../05-lampiran/glosarium.md#dependency-injection), konfigurasi berlapis, logging, authentication, EF Core, HTTP resilience, dan OpenTelemetry dirilis dalam satu siklus yang selaras.

Saat membaca `Program.cs`, Anda menelusuri alur hidup aplikasi secara linear: registrasi service, pembangunan host, urutan middleware HTTP eksplisit, pemetaan endpoint, lalu eksekusi server. Pada sistem **PT Jati Rekaan Furnitama**, penyesuaian `ForwardedHeaders` di belakang reverse proxy atau injeksi `TimeProvider.System` tersedia langsung tanpa mencari package pihak ketiga.

Kelemahannya adalah ketergantungan arah ekosistem pada satu vendor dan beban warisan korporat (misalnya aplikasi gudang WCF di .NET Framework Windows). Selain itu, urutan middleware yang manual membuat salah baris—seperti menaruh `UseAuthorization()` sebelum `UseAuthentication()`—langsung memicu bug keamanan atau salah baca IP client.

### Spring Boot 4.2 (Java 25): convention-over-configuration di atas JVM

Spring Boot lahir untuk memangkas konfigurasi XML Spring klasik lewat [starter](../../05-lampiran/glosarium.md#starter) dan [auto-configuration](../../05-lampiran/glosarium.md#auto-configuration). Nilai default yang teruji langsung aktif begitu library masuk ke classpath, tetapi setiap bean tetap bisa di-override ketika kebutuhan bisnis menuntutnya.

Keunggulan utamanya adalah kedewasaan ekosistem JVM selama hampir tiga dekade. Di **Bank Kenari (PT Bank Kenari Nusantara)**, kebutuhan sistem mencakup transaksi ACID ketat, proses akhir hari (EOD) dengan Spring Batch, event streaming Apache Kafka, integrasi ISO 8583, dan observabilitas via `spring-boot-starter-opentelemetry`. Kehadiran [virtual threads](../../05-lampiran/glosarium.md#virtual-threads) di Java 25 memungkinkan kode imperatif yang mudah di-debug melayani beban I/O-bound tinggi tanpa migrasi penuh ke model reaktif.

Trade-off pendekatan otomatis ini adalah berkurangnya keterlihatan alur startup. Satu library di `pom.xml` dapat mendaftarkan puluhan bean secara diam-diam. Saat terjadi konflik versi atau kegagalan boot, debugging menuntut pemahaman `@ConditionalOn*` dan pembacaan laporan kondisi auto-configuration.

### NestJS 12 (TypeScript 7, Node.js 26): struktur modular di atas Node.js

Express memberi kebebasan tinggi tetapi kerap melahirkan utang arsitektur saat tim membesar. NestJS menanamkan struktur modular terinspirasi Angular—`Module`, `Controller`, `Provider`, `Guard`, `Interceptor`, dan `Pipe`—ke atas Node.js agar basis kode tetap konsisten lintas developer.

Bagi **AntreRapi (PT Antre Rapi Nusantara)**, nilai terbesarnya adalah menyatukan backend dan frontend dalam satu bahasa TypeScript (`strict: true`). Kontrak DTO dan validasi jadwal mudah diselaraskan. Lapisan HTTP juga terpisah lewat adapter, sehingga tim bisa memilih Express (ekosistem middleware luas) atau Fastify (throughput dan serialisasi JSON lebih cepat) tanpa menulis ulang controller bisnis.

Konsekuensinya terletak pada ketergantungan metadata runtime dan integrasi pihak ketiga. Karena tipe TypeScript hilang saat kompilasi, DI berbasis kelas masih bertumpu pada `reflect-metadata` dan decorator. Komponen inti seperti Prisma 7, driver `pg`, client `ioredis`, dan `@nats-io/jetstream` berasal dari ekosistem terpisah sehingga kompatibilitas versinya harus dikelola disiplin oleh tim.

```mermaid
flowchart LR
    subgraph ASP["ASP.NET Core 10"]
        A1["Satu vendor: Microsoft"] --> A2["Kestrel + DI + EF Core"]
        A2 --> A3["PT Jati Rekaan Furnitama"]
    end

    subgraph SPR["Spring Boot 4.2"]
        S1["Ekosistem JVM + BOM"] --> S2["Starter + Virtual Threads + OTel"]
        S2 --> S3["Bank Kenari Nusantara"]
    end

    subgraph NST["NestJS 12"]
        N1["Modular full-stack TS"] --> N2["Module + Prisma + Fastify"]
        N2 --> N3["AntreRapi Nusantara"]
    end
```

### Perbandingan langsung kode entrypoint

Perbedaan ketiga filosofi tampak jelas pada titik masuk aplikasi dari modul 17 di masing-masing track.

```csharp
// File: 01-aspnet-core/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/src/Belajar.AnatomiApi/Program.cs
using Microsoft.AspNetCore.HttpOverrides;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.Configure<ForwardedHeadersOptions>(options =>
{
    options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
});

var app = builder.Build();
app.UseForwardedHeaders();

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/error");
}

app.MapGet("/health", (TimeProvider timeProvider) => Results.Ok(new
{
    Status = "Healthy",
    TimestampUtc = timeProvider.GetUtcNow()
}));

app.Run();
```

Di ASP.NET Core, registrasi DI, opsi proxy, error handler, dan route tertulis eksplisit dalam satu alur. Tidak ada component scanning tersembunyi. Bandingkan dengan Spring Boot 4.2:

```java
// File: 02-spring-boot/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/bank-anatomi/src/main/java/com/example/belajar/anatomi/AnatomiBankApplication.java
package com.example.belajar.anatomi;

import java.time.Clock;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class AnatomiBankApplication {

    public static void main(String[] args) {
        SpringApplication.run(AnatomiBankApplication.class, args);
    }

    // Menyediakan Clock UTC agar seluruh komponen waktu mudah diuji secara deterministik.
    @Bean
    Clock systemClock() {
        return Clock.systemUTC();
    }
}
```

Anotasi `@SpringBootApplication` memicu component scanning, konfigurasi Java, dan auto-configuration classpath secara otomatis (`spring-boot-starter-webmvc` langsung menyalakan Tomcat dan `DispatcherServlet`). Sebaliknya, NestJS 12 memisahkan bootstrap HTTP dari graf modul:

```typescript
// File: 03-nestjs/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/antrerapi-anatomi/src/main.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableShutdownHooks();
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
}

await bootstrap();
```

```typescript
// File: 03-nestjs/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/antrerapi-anatomi/src/app.module.ts
import { Module } from '@nestjs/common';
import { CatalogModule } from './catalog/catalog.module.js';
import { HealthModule } from './health/health.module.js';

@Module({
  imports: [HealthModule, CatalogModule],
})
export class AppModule {}
```

Perhatikan tiga detail pada NestJS: `import 'reflect-metadata'` wajib dimuat di awal agar metadata DI terbaca; `app.enableShutdownHooks()` harus dipanggil manual agar sinyal `SIGTERM` Kubernetes atau Cloud Run menutup koneksi dengan bersih; dan alamat bind `0.0.0.0` diperlukan di dalam container.

### Mode kegagalan khas per filosofi

- **ASP.NET Core:** salah urutan middleware atau captive dependency (meng-inject service `Scoped` seperti `DbContext` ke dalam `Singleton`), memicu kebocoran state lintas request atau exception saat startup validation diaktifkan.
- **Spring Boot:** konflik auto-configuration akibat classpath pollution, serta self-invocation method `@Transactional` di dalam class yang sama yang melewati proxy AOP sehingga rollback gagal diam-diam.
- **NestJS:** circular dependency antar-modul yang ditambal `forwardRef()`, serta operasi CPU sinkron atau regex mahal yang memblokir [event loop](../../05-lampiran/glosarium.md#event-loop) untuk seluruh request aktif.

### Standar domain bersama: presisi uang dan waktu deterministik

Meski ketiga filosofi berbeda, aturan domain finansial dan penjadwalan di ketiga capstone menuntut disiplin serupa. Uang tidak pernah boleh memakai floating-point biner (`float`, `double`, atau `number` desimal bebas). Di **PT Jati Rekaan Furnitama**, perhitungan harga papan jati dan PPN memakai `decimal` di C# dengan pembulatan eksplisit `MidpointRounding`. Di **Bank Kenari (PT Bank Kenari Nusantara)**, nominal saldo dan bunga memakai `BigDecimal` dengan scale dan `RoundingMode` eksplisit di Java. Di **AntreRapi (PT Antre Rapi Nusantara)**, biaya layanan dan DP disimpan dalam minor unit rupiah integer atau `bigint` agar terhindar dari galat representasi IEEE 754.

Aturan serupa berlaku untuk waktu. Ketiga stack menyimpan timestamp dalam UTC dan hanya mengonversi ke `Asia/Jakarta` (WIB), `Asia/Makassar` (WITA), atau `Asia/Jayapura` (WIT) pada batas presentasi. Agar skenario jatuh tempo faktur, cut-off EOD bank, dan batas waktu reschedule booking dapat diuji tanpa menunggu jam dinding berjalan, kode bisnis wajib menerima abstraksi waktu dari DI container: `TimeProvider` di ASP.NET Core 10, `Clock` di Spring Boot 4.2, serta provider clock yang di-inject di NestJS 12.

---

## 2. Anatomi ekosistem, runtime, dan siklus hidup rilis

Pemilihan stack bukan hanya soal minggu pertama development, melainkan biaya upgrade, manajemen dependency, dan stabilitas operasi bertahun-tahun.

| Dimensi | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Bahasa dan runtime** | C# 14 / .NET 10 LTS | Java 25 LTS / JVM | TypeScript 7 / Node.js 26 LTS |
| **Package manager** | NuGet | Maven atau Gradle | pnpm atau npm |
| **Web server bawaan** | Kestrel (HTTP/1.1–3) | Tomcat atau Undertow | Express atau Fastify adapter |
| **Model konkurensi** | Thread pool + `Task` | Virtual threads + platform | Event loop + `Promise` + Worker |
| **Data access di repo** | EF Core 10 | Spring Data JPA / Hibernate | Prisma 7 + SQL kustom + `pg` |
| **Observabilitas** | `ActivitySource` + OTel SDK | Micrometer + `spring-boot-starter-opentelemetry` | `@opentelemetry/sdk-node` |
| **Kompilasi ringan** | [Native AOT](../../05-lampiran/glosarium.md#native-aot) | GraalVM / Project Leyden | `swc` / `esbuild` bundle |
| **Siklus LTS** | Tiap 2 tahun (dukungan 3 tahun) | Java LTS tiap 2 tahun | Node.js genap LTS (30 bulan) |
| **Orkestrasi lokal** | .NET Aspire + Compose | Spring Boot Compose + Testcontainers | Compose + Turborepo/Nx |

### Risiko rantai pasok dan manajemen dependency

Pada Spring Boot 4.2, parent BOM `spring-boot-starter-parent` versi `4.2.0` mengunci kompatibilitas ratusan dependency—dari driver JDBC hingga `spring-boot-starter-opentelemetry`—sehingga tim tidak perlu menebak versi transitive secara manual.

Pada ASP.NET Core 10, metapackage framework menjaga grafik dependency tetap ringkas. Namun, tim tetap wajib memantau perubahan lisensi library komunitas .NET populer—seperti MediatR, AutoMapper, MassTransit v9, atau FluentAssertions v8—karena pergeseran ke lisensi komersial berdampak langsung pada kepatuhan distribusi korporasi.

Pada NestJS 12, ekosistem npm sangat terfragmentasi. Repository ini memakai `pnpm` dengan lockfile ketat dan pinning versi eksplisit. Tanpa isolasi `node_modules` milik `pnpm`, proyek rentan terhadap phantom dependency: aplikasi lulus di laptop developer tetapi gagal build di CI atau container production.

### Evolusi runtime dan batas nyatanya

Ketiga runtime terus memangkas [cold start](../../05-lampiran/glosarium.md#cold-start) dan penggunaan memori, tetapi setiap fitur membawa batasan operasional:

1. **Native AOT (.NET 10):** Binary native tanpa JIT memangkas startup dan memori, tetapi membatasi refleksi dinamis serta trimming library tertentu. Cocok untuk Minimal APIs kecil di PT Jati Rekaan Furnitama; untuk monolith ERP besar yang sarat fitur EF Core dinamis, JIT standar tetap lebih aman.
2. **Virtual threads (Java 25) dan Project Leyden:** OpenJDK JEP 491 menghilangkan sebagian besar pinning virtual threads di blok `synchronized`, meningkatkan efisiensi I/O-bound di Bank Kenari. Namun, virtual threads tidak memperbesar pool database: 10.000 thread yang berebut HikariCP berkapasitas 20 koneksi tetap akan mengantre dan timeout. Project Leyden (JEP 483) menyediakan AOT cache untuk mempercepat startup tanpa seluruh batasan GraalVM Native Image.
3. **Type stripping (Node.js 26):** Node.js 26 dapat menjalankan sintaks TypeScript yang bisa dihapus (erasable syntax) secara langsung. Fitur ini praktis untuk skrip cepat, tetapi tidak mendukung `emitDecoratorMetadata` milik NestJS 12. Aplikasi production tetap harus di-build lewat `tsc` atau `swc` ke JavaScript ESM di `dist/`.

### Perbandingan file manifest proyek

Perbedaan beban kurasi tampak dari manifest modul 17. Pada ASP.NET Core 10, `.csproj` tetap tipis karena base SDK sudah mencakup web server, DI, dan serializer:

```xml
<!-- File: 01-aspnet-core/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/src/Belajar.AnatomiApi/Belajar.AnatomiApi.csproj -->
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup>
    <TargetFramework>net10.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
  </PropertyGroup>
</Project>
```

Pada Spring Boot 4.2, `pom.xml` mewarisi BOM starter untuk menyelaraskan versi library enterprise:

```xml
<!-- File: 02-spring-boot/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/bank-anatomi/pom.xml -->
<parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>4.2.0</version>
    <relativePath/>
</parent>
<properties>
    <java.version>25</java.version>
</properties>
<dependencies>
    <dependency>
        <groupId>org.springframework.boot</groupId>
        <artifactId>spring-boot-starter-webmvc</artifactId>
    </dependency>
</dependencies>
```

Sedangkan pada file `03-nestjs/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/kode/antrerapi-anatomi/package.json`, runtime dependency, HTTP adapter, dan compiler tooling dikunci terpisah dengan `pnpm`:

```json
{
  "name": "belajar-anatomi-nestjs",
  "type": "module",
  "packageManager": "pnpm@10.15.0",
  "dependencies": {
    "@nestjs/common": "12.6.3",
    "@nestjs/core": "12.6.3",
    "@nestjs/platform-express": "12.6.3",
    "@nestjs/platform-fastify": "12.6.3",
    "reflect-metadata": "0.2.2",
    "rxjs": "7.8.2"
  },
  "devDependencies": {
    "@swc/core": "1.16.30",
    "@types/node": "26.6.11",
    "typescript": "7.0.2",
    "vitest": "5.1.2"
  }
}
```

---

## 3. Batas platform, keamanan bawaan, dan miskonsepsi umum di ekosistem

Banyak insiden production bukan berasal dari bug framework, melainkan miskonsepsi yang terbawa saat berpindah stack.

### CORS hanya berlaku di browser

CORS (Cross-Origin Resource Sharing) adalah mekanisme **browser-only**. Browser membaca header respons untuk memutuskan apakah skrip frontend boleh membaca hasil API lintas origin. Client non-browser seperti `curl`, Postman, atau server penyerang mengabaikan header CORS sepenuhnya.

Baik `AddCors()` (ASP.NET Core), `CorsConfigurationSource` (Spring Security), maupun `@fastify/cors` / `enableCors()` (NestJS) tidak menggantikan autentikasi. Endpoint **PT Jati Rekaan Furnitama**, **Bank Kenari (PT Bank Kenari Nusantara)**, dan **AntreRapi (PT Antre Rapi Nusantara)** tetap wajib dilindungi JWT/OIDC, signature HMAC untuk webhook, serta otorisasi level resource. Lihat praktiknya pada [Modul 28 ASP.NET Core](../../01-aspnet-core/bagian-3-production-ready/28-security-hardening-dan-kepatuhan/README.md).

### Cloud SQL Auth Proxy bukan connection pooler

Pada deployment Cloud Run seperti arsitektur AntreRapi di [Modul 46 NestJS](../../03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md), **Cloud SQL Auth Proxy bukan connection pooler**. Alat ini hanya menyediakan tunnel terenkripsi berbasis autentikasi IAM agar aplikasi tidak membuka port `5432` ke internet publik.

Jika autoscaling menyalakan 40 container instance dan tiap instance menahan pool lokal 15 koneksi (`pg.Pool`, `Npgsql`, atau `HikariCP`), proxy tetap meneruskan hingga 600 koneksi TCP ke PostgreSQL dan menghabiskan `max_connections`. Solusinya adalah memakai connection pooler sesungguhnya (seperti PgBouncer atau managed pooler), membatasi ukuran pool per instance secara konservatif, dan menerapkan acquire timeout agar kegagalan terdeteksi cepat.

### Jurang antara `InMemory*` stub dan adapter production

Pada NestJS, unit test dengan class `InMemory*` berbasis `Map` memang cepat untuk memverifikasi logika domain murni. Namun, stub memori tidak pernah mensimulasikan exclusion constraint `tstzrange` PostgreSQL, kebijakan [Row-Level Security](../../05-lampiran/glosarium.md#row-level-security) (RLS), deadlock konkuren, timeout Redis, atau redelivery at-least-once broker pesan.

Adapter nyata—`pg` untuk PostgreSQL, `ioredis` untuk Redis, dan `@nats-io/jetstream` untuk messaging [idempotent](../../05-lampiran/glosarium.md#idempotency)—wajib diuji lewat integration test dengan container asli (Testcontainers), setara dengan `WebApplicationFactory` di ASP.NET Core dan `@SpringBootTest` di Spring Boot. Strategi ganda ini memberi Anda umpan balik cepat dari unit test sekaligus jaminan perilaku nyata sebelum kode menyentuh production.

### Evolusi arsitektur yang sehat dari monolith ke layanan terdistribusi

Kesalahan umum lain di ketiga ekosistem adalah memulai proyek baru langsung sebagai microservices. Baik **PT Jati Rekaan Furnitama**, **Bank Kenari (PT Bank Kenari Nusantara)**, maupun **AntreRapi (PT Antre Rapi Nusantara)** sengaja dimulai sebagai monolith yang rapi, berevolusi menjadi modular monolith dengan batas modul eksplisit, lalu mengekstrak layanan tertentu (seperti `Inventory` via gRPC, `notification-service` via NATS, atau layanan pembayaran terpisah) hanya ketika muncul alasan operasional yang terukur: kebutuhan scaling independen, isolasi kegagalan, atau otonomi jadwal rilis antar-tim. Filosofi framework yang berbeda tidak mengubah aturan dasar ini; biaya jaringan, konsistensi terdistribusi, dan debugging lintas trace selalu jauh lebih mahal daripada panggilan fungsi di dalam satu proses.

| Miskonsepsi umum | Realitas teknis | Dampak di capstone |
|---|---|---|
| CORS memblokir request tak sah | Browser-only; diabaikan client HTTP lain | Endpoint internal atau webhook ditembak langsung |
| Cloud SQL Auth Proxy = pooler | Hanya tunnel terenkripsi IAM | Koneksi PostgreSQL habis saat autoscale |
| Test `InMemory*` cukup | Tidak menguji lock SQL, RLS, atau jaringan | Double-booking atau mutasi ganda di production |
| ORM menghapus kebutuhan SQL | EF Core, JPA, dan Prisma 7 tetap butuh SQL | N+1 query atau constraint gagal dieksekusi |
| Uang aman memakai `float` | Galat biner merusak pembulatan | Selisih faktur pajak, jurnal, atau DP booking |

> [!IMPORTANT]
> **Di production:** Kedalaman tim menangani failure mode operasional—connection pooling, migrasi zero-downtime, observability [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry), serta integration test dengan adapter nyata—jauh lebih menentukan keandalan sistem daripada selisih benchmark sintetis HTTP antar-framework.

> [!WARNING]
> **Jebakan:** Mengira satu framework otomatis menghasilkan sistem aman atau scalable. Spring Boot tidak mencegah deadlock saldo jika urutan lock tidak deterministik. ASP.NET Core tidak cepat bila tabel mutasi stok tanpa index. NestJS tidak mengisolasi tenant jika hanya mengandalkan filter `WHERE` manual tanpa RLS di database.

---

## 4. Peta pasar kerja, struktur tim, dan domain industri di Indonesia

Di Indonesia, pilihan stack mengikuti sejarah industri, mitra integrasi, regulasi, dan pasokan talenta—bukan sekadar tren media sosial.

### ASP.NET Core (C#): manufaktur, ERP, logistik, dan korporasi B2B

Banyak pabrik, distributor, konglomerasi ritel, dan rumah sakit beroperasi di atas Windows Server, Active Directory / Entra ID, dan SQL Server. Migrasi bertahap dari .NET Framework atau WCF menuju ASP.NET Core 10 menjadi pilihan alami. [Capstone Mini ERP Manufaktur](../../01-aspnet-core/capstone-erp-manufaktur/README.md) milik **PT Jati Rekaan Furnitama** mencerminkan kebutuhan ini: approval pembelian bertingkat, stok multi-gudang presisi `decimal`, faktur pajak CoreTax via PJAP simulasi, dan pola strangler fig untuk aplikasi scanner gudang lama. Kanal rekrutmen senior banyak berjalan lewat headhunter korporasi dan vendor ERP.

### Spring Boot (Java): perbankan, fintech terregulasi, dan BUMN

Bank umum, bank digital, payment gateway berlisensi Bank Indonesia, dan BUMN bertumpu pada JVM karena auditabilitas, kekuatan transaksi ACID, [outbox pattern](../../05-lampiran/glosarium.md#outbox-pattern), serta ketersediaan engineer senior Java lokal. [Capstone Mini Core Banking](../../02-spring-boot/capstone-core-banking/README.md) milik **Bank Kenari (PT Bank Kenari Nusantara)** memodelkan ledger double-entry, maker-checker, proses EOD, integrasi BI-FAST/QRIS/SNAP BI, dan ATM legacy ISO 8583.

### NestJS (TypeScript): startup SaaS, software house, dan produk agile

Startup B2B SaaS dan software house memilih NestJS demi kecepatan iterasi dengan satu bahasa full-stack bersama React, Next.js, atau Angular. [Capstone AntreRapi SaaS Booking](../../03-nestjs/capstone-saas-booking/README.md) milik **AntreRapi (PT Antre Rapi Nusantara)** menggambarkan profil ini: booking multi-tenant, WhatsApp, webhook Midtrans/Xendit sandbox, dashboard Socket.IO, dan deployment hemat di Cloud Run. Karena pasokan kandidat entry-level TypeScript sangat besar, pembeda utama level senior adalah penguasaan database relasional, RLS, dan pengujian adapter nyata.

| Faktor pasar Indonesia | ASP.NET Core (PT Jati Rekaan Furnitama) | Spring Boot (Bank Kenari) | NestJS (AntreRapi) |
|---|---|---|---|
| **Industri dominan** | Manufaktur, ERP, logistik, B2B | Bank, payment gateway, BUMN | Startup SaaS, UMKM, software house |
| **Kanal rekrutmen** | Headhunter korporasi, vendor ERP | Perbankan, fintech, MT program | Portal publik, komunitas JS/TS |
| **Tekanan kepatuhan** | CoreTax/PJAP, audit ERP, UU PDP | Regulasi BI/OJK, SNAP BI, UU PDP | Isolasi multi-tenant, UU PDP |
| **Sistem legacy khas** | .NET Framework, WCF, SQL Server | ISO 8583, batch file, Oracle | Express tanpa tipe, skrip ad-hoc |
| **Pembeda level senior** | Domain transaksi, strangler fig | Konsistensi ledger, pool sizing, OTel | RLS, concurrency SQL, adapter nyata |

### Sinyal evaluasi teknis saat wawancara backend

Di ketiga ceruk pasar tersebut, perusahaan jarang menggali trik sintaks tersembunyi ketika merekrut level mid hingga senior. Pertanyaan wawancara lebih sering menguji ketangguhan desain pada kondisi gagal. Untuk peran ASP.NET Core di korporasi ERP, kandidat lazimnya diuji soal desain `DbContext` per request, penanganan optimistic concurrency pada stok gudang, serta pemisahan migrasi sistem lama via strangler fig. Untuk peran Spring Boot perbankan, fokus berpindah ke isolasi transaksi, urutan lock deterministik guna mencegah deadlock antar-rekening, mekanisme idempotency pembayaran (`Idempotency-Key` dan `X-EXTERNAL-ID`), serta pelacakan latency lewat OpenTelemetry. Sementara itu, pada wawancara NestJS di startup SaaS, interviewer senior akan membedah cara Anda mencegah kebocoran data lintas tenant, menghindari N+1 query di Prisma atau SQL mentah, menjaga event loop tetap responsif, serta membedakan kapan test `InMemory*` cukup dan kapan Testcontainers mutlak dibutuhkan.

> [!TIP]
> Menguasai dua dari tiga track memberi keunggulan karier nyata di Indonesia: Anda menilai sistem berdasarkan konteks organisasi dan risiko operasi, bukan fanatisme bahasa.

---

## 5. Strategi transfer pengetahuan lintas framework dan navigasi perbandingan

Setelah menuntaskan Bagian I dan II di dua track, sekitar 70 persen konsep backend sudah berpindah utuh. Yang berubah umumnya hanya istilah lokal, nilai default, dan perkakas bawaannya.

```mermaid
flowchart TD
    CORE["Konsep Backend Universal"]
    CORE --> DI["DI dan Lifecycle (P03)"]
    CORE --> PIPE["Request Pipeline (P04)"]
    CORE --> DATA["Data Access dan ORM (P05)"]
    CORE --> CONC["Model Concurrency (P06)"]
    CORE --> SEC["Security, Testing, Performa (P07-P08)"]
    DI --> DEC["Keputusan Arsitektur (P09)"]
    PIPE --> DEC
    DATA --> DEC
    CONC --> DEC
    SEC --> DEC
```

Gunakan peta berikut untuk menelusuri modul track dan perbandingan lanjutan:

| Konsep inti | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 | Perbandingan |
|---|---|---|---|---|
| **Anatomi & bootstrap** | [Modul 17](../../01-aspnet-core/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) | [Modul 17](../../02-spring-boot/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) | [Modul 17](../../03-nestjs/bagian-2-fondasi-framework/17-mengenal-framework-dan-anatomi-project/README.md) | [P02](../P02-rosetta-stone/README.md) |
| **DI & lifecycle** | [Modul 18](../../01-aspnet-core/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md) | [Modul 18](../../02-spring-boot/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md) | [Modul 18](../../03-nestjs/bagian-2-fondasi-framework/18-dependency-injection-dan-ioc/README.md) | [P03](../P03-dependency-injection-dan-lifecycle/README.md) |
| **Request pipeline** | Middleware Kestrel | Filter & interceptor | Guard, pipe, interceptor | [P04](../P04-request-pipeline/README.md) |
| **Transaksi & concurrency** | [Modul 25](../../01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) | [Modul 25](../../02-spring-boot/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) | [Modul 25](../../03-nestjs/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) | [P05](../P05-data-access-dan-orm/README.md), [P06](../P06-model-concurrency/README.md) |
| **[Modular monolith](../../05-lampiran/glosarium.md#modular-monolith) & [bounded context](../../05-lampiran/glosarium.md#bounded-context)** | [Modul 37](../../01-aspnet-core/bagian-4-arsitektur/37-modular-monolith/README.md) | [Modul 37](../../02-spring-boot/bagian-4-arsitektur/37-modular-monolith/README.md) | [Modul 37](../../03-nestjs/bagian-4-arsitektur/37-modular-monolith/README.md) | [P09](../P09-kapan-memilih-yang-mana/README.md) |
| **Observability & cloud** | [Modul 46](../../01-aspnet-core/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) | [Modul 44](../../02-spring-boot/bagian-5-devops/44-observability/README.md), [Modul 46](../../02-spring-boot/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) | [Modul 46](../../03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) | [P07](../P07-security-dan-testing/README.md), [P08](../P08-performa-dan-footprint/README.md) |

Saat mempelajari fitur baru di framework mana pun, biasakan mengajukan tiga pertanyaan: masalah universal apa yang diselesaikan, asumsi default apa yang diambil diam-diam, dan kegagalan apa yang muncul jika asumsi itu dilanggar di production.

---

## Latihan analisis

1. **[Dasar] Audit lowongan backend Indonesia**
   Pilih masing-masing satu lowongan aktif di Indonesia untuk kategori manufaktur/ERP, perbankan/payment gateway, dan startup SaaS. Catat stack, database, broker, protokol integrasi, dan syarat keamanan.
   - *Kriteria selesai:* Satu tabel perbandingan berisi ketiga lowongan dengan minimal lima kolom teknis tanpa data pribadi pelamar.

2. **[Menengah] Evaluasi `InMemory*` versus adapter nyata**
   Bandingkan ketiga manifest modul 17 (`Belajar.AnatomiApi.csproj`, `pom.xml`, `package.json`). Lalu ambil satu alur kritis **AntreRapi (PT Antre Rapi Nusantara)** dan identifikasi tiga risiko yang lolos dari unit test `InMemory*` namun gagal di `pg`, `ioredis`, atau `@nats-io/jetstream`.
   - *Kriteria selesai:* Memo teknis satu halaman yang memetakan setiap risiko ke skenario integration test Testcontainers beserta ekspektasi hasil gagal dan berhasil.

3. **[Menengah] Koreksi klaim keamanan dan pooling**
   Evaluasi rancangan hipotetis **Bank Kenari (PT Bank Kenari Nusantara)** atau **AntreRapi (PT Antre Rapi Nusantara)** yang menganggap CORS memblokir skrip penyerang dan Cloud SQL Auth Proxy menggantikan connection pooler.
   - *Kriteria selesai:* Dokumen koreksi menjelaskan sifat browser-only CORS, peran tunnel IAM Cloud SQL Auth Proxy, dua kontrol autentikasi nyata, serta perhitungan `jumlah instance × ukuran pool` terhadap `max_connections`.

4. **[Tantangan] ADR integrasi pasca-akuisisi**
   Bayangkan **PT Jati Rekaan Furnitama** mengakuisisi distributor yang memakai monolith Express tanpa tipe dan frontend Next.js. Tulis ADR singkat yang membandingkan: (a) mempertahankan layanan sebagai NestJS 12 dengan kontrak OpenAPI dan OpenTelemetry seragam, atau (b) menulis ulang ke ASP.NET Core 10.
   - *Kriteria selesai:* ADR memuat konteks bisnis, trade-off talenta/biaya/risiko, satu pemicu yang membalik keputusan, dan metrik pemantauan pasca-migrasi.

---

## Ringkasan

- ASP.NET Core 10 (C# 14, .NET 10) menonjolkan keterpaduan ekosistem Microsoft, pipeline middleware eksplisit, dan opsi performa tinggi hingga Native AOT.
- Spring Boot 4.2 (Java 25) mengandalkan convention-over-configuration di atas ekosistem JVM, BOM starter (`spring-boot-starter-opentelemetry`), dan virtual threads untuk beban I/O-bound.
- NestJS 12 (TypeScript 7, Node.js 26) membawa arsitektur modular ke ekosistem Node.js untuk kecepatan full-stack TypeScript dengan trade-off metadata runtime dan kurasi library eksternal.
- CORS hanya berlaku di browser (bukan autentikasi), Cloud SQL Auth Proxy bukan connection pooler, dan `InMemory*` stub tidak menggantikan test terhadap `pg`, `ioredis`, dan `@nats-io/jetstream`.
- Pasar kerja Indonesia terbagi jelas: ERP/korporat (**PT Jati Rekaan Furnitama** / ASP.NET Core), perbankan/BUMN (**Bank Kenari (PT Bank Kenari Nusantara)** / Spring Boot), dan startup SaaS (**AntreRapi (PT Antre Rapi Nusantara)** / NestJS).
- Gunakan [glosarium lintas framework](../../05-lampiran/glosarium.md) dan seri `P02`–`P09` untuk mentransfer ~70 persen konsep backend universal lintas stack.

---

## Referensi resmi

- [Microsoft Learn — ASP.NET Core Fundamentals & Generic Host Overview](https://learn.microsoft.com/aspnet/core/fundamentals/)
- [Microsoft Learn — ASP.NET Core Support for Native AOT](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot)
- [Microsoft Learn — Kestrel Web Server Implementation in ASP.NET Core](https://learn.microsoft.com/aspnet/core/fundamentals/servers/kestrel)
- [Spring Boot Reference — Auto-Configuration & `@SpringBootApplication`](https://docs.spring.io/spring-boot/reference/using/auto-configuration.html)
- [Spring Boot Reference — Observability & OpenTelemetry Support](https://docs.spring.io/spring-boot/reference/actuator/observability.html)
- [Oracle Java 25 — Virtual Threads Guide](https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html)
- [OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning](https://openjdk.org/jeps/491)
- [NestJS Documentation — First Steps, Controllers, Providers & Modules](https://docs.nestjs.com/first-steps)
- [NestJS Documentation — Lifecycle Events & Graceful Shutdown](https://docs.nestjs.com/fundamentals/lifecycle-events)
- [Node.js Documentation — TypeScript Support & Type Stripping](https://nodejs.org/docs/latest/api/typescript.html)
- [Prisma Documentation — Database Mapping (`@map`, `@@map`)](https://www.prisma.io/docs/orm/prisma-schema/data-model/database-mapping)

---

[Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P02 · Rosetta Stone: satu konsep, tiga implementasi](../P02-rosetta-stone/README.md) →
