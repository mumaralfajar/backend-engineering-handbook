# P09 · Kapan memilih yang mana

> **Bagian:** 04 · Perbandingan · **Level:** Lanjut · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan P01–P08 atau minimal dua track hingga Bagian V.

Tidak ada satu backend framework terbaik untuk semua produk. Keputusan arsitektur yang matang selalu menyeimbangkan kebutuhan domain bisnis, kendala operasional (biaya cloud, [cold start](../../05-lampiran/glosarium.md#cold-start), regulasi, dan audit), profil keahlian tim, serta biaya rekrutmen dan pemeliharaan lima tahun ke depan. Ketika Anda memilih ASP.NET Core 10 (C# 14, .NET 10), Spring Boot 4.2 (Java 25), atau NestJS 12 (TypeScript 7, Node.js 26), Anda sebenarnya tidak sedang memilih sintaks bahasa—Anda sedang memilih runtime, ekosistem library, model concurrency, budaya rekayasa, dan pola kegagalan yang akan tim Anda tangani setiap hari di production.

Modul penutup bagian perbandingan ini menyatukan seluruh temuan dari [P01](../P01-filosofi-ekosistem-dan-pasar-kerja/README.md) sampai [P08](../P08-performa-dan-footprint/README.md) menjadi kerangka keputusan praktis. Kita akan menguji keputusan tersebut langsung pada tiga konteks domain nyata di handbook ini: **PT Jati Rekaan Furnitama** (Mini ERP Manufaktur pada ASP.NET Core 10), **Bank Kenari (PT Bank Kenari Nusantara)** (Mini Core Banking pada Spring Boot 4.2), dan **AntreRapi (PT Antre Rapi Nusantara)** (SaaS Booking Multi-tenant pada NestJS 12).

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. **Mengevaluasi** kecocokan ASP.NET Core 10, Spring Boot 4.2, dan NestJS 12 terhadap kendala domain bisnis, arsitektur integrasi, serta topologi tim menggunakan pohon keputusan dan matriks skoring multi-dimensi.
2. **Membandingkan** trade-off mekanis ketiga runtime—mulai dari integritas transaksi, locking database, presisi uang, konfigurasi [observability](../../05-lampiran/glosarium.md#observability), hingga pemisahan adapter test dan production—melalui potongan kode berdampingan dari tiga capstone.
3. **Mendiagnosis** failure mode dan asumsi keliru yang sering merusak proyek production, seperti blocking event loop, salah memahami peran CORS atau Cloud SQL Auth Proxy, penggunaan adapter in-memory di production, serta jebakan lisensi dependency.
4. **Menyusun** [ADR](../../05-lampiran/glosarium.md#adr) (Architecture Decision Record) yang dapat diaudit untuk memilih stack backend, lengkap dengan analisis konsekuensi, estimasi biaya operasional, dan strategi migrasi bertahap.
5. **Merancang** jalur penguatan karier berbasis pola T-shaped yang relevan dengan pasar kerja backend di Indonesia tanpa terjebak pada resume-driven development.

---

## 1. Filosofi arsitektur dan pohon keputusan pemilihan framework

Sebelum membandingkan fitur teknis, kita perlu melihat akar filosofi masing-masing ekosistem karena filosofi itulah yang menentukan arah evolusi framework lima tahun ke depan. ASP.NET Core 10 dibangun di atas model **keterpaduan vertikal**: compiler Roslyn, runtime .NET 10, server HTTP Kestrel, library kriptografi, container [dependency injection](../../05-lampiran/glosarium.md#dependency-injection), ORM EF Core, serta sistem konfigurasi dirancang oleh satu vendor besar (Microsoft) agar bekerja seragam. Dampaknya, tim jarang berdebat soal pilihan HTTP server atau DI container, dokumentasi resmi sangat koheren, dan dukungan [Native AOT](../../05-lampiran/glosarium.md#native-aot) matang di level platform. Komprominya adalah ketergantungan konvensi yang kuat pada arah ekosistem .NET dan kebutuhan memeriksa ulang perubahan lisensi library pihak ketiga tertentu (misalnya MediatR, AutoMapper, MassTransit v9, FluentAssertions v8, serta QuestPDF untuk perusahaan di atas ambang pendapatan tertentu).

Spring Boot 4.2 di atas Java 25 menganut filosofi **konvensi perusahaan berbasis standar terbuka**. Java tidak dimiliki satu kerangka kerja tunggal: JPA, Jakarta Validation, JDBC, Micrometer, dan spesifikasi keamanan dibangun agar lintas vendor. Spring Boot menjahit kepingan tersebut lewat auto-configuration dan ekosistem proyek saudara yang luas (Spring Security, Spring Batch, Spring Data, Spring Modulith, Spring AI). Pada baseline Java 25, [virtual threads](../../05-lampiran/glosarium.md#virtual-threads) menghilangkan dilema klasik antara gaya kode blocking yang mudah dibaca dan skalabilitas I/O tinggi, terutama setelah JEP 491 menghilangkan pinning di blok `synchronized`. Komprominya adalah footprint memori awal JVM yang lebih tinggi, waktu warm-up JIT, serta permukaan konfigurasi yang jauh lebih lebar sehingga engineer pemula bisa tersesat jika tidak disiplin menjaga versi dependency dan batas arsitektur.

NestJS 12 di atas TypeScript 7 dan Node.js 26 mengambil filosofi **produktivitas lintas lapisan dengan struktur terinspirasi enterprise**. Berbeda dari framework JavaScript minimalis yang menyerahkan seluruh arsitektur ke developer, NestJS menghadirkan `Module`, `Controller`, `Provider`, `Guard`, `Interceptor`, dan `Pipe` agar kode tim tetap rapi seiring membesarnya fitur. Keunggulan utamanya terletak pada satu bahasa yang sama antara backend, frontend, dan worker ringan—menghemat biaya perpindahan konteks (context switching) di tim startup kecil. Namun, di balik kenyamanan tersebut ada fakta teknis yang tidak bisa ditawar: V8 tetap menjalankan kode JavaScript di satu [event loop](../../05-lampiran/glosarium.md#event-loop) utama per proses, TypeScript tetap bersifat structural dan hilang saat runtime (sehingga validasi payload wajib memakai schema runtime seperti Zod), serta ekosistem database dan queue menuntut Anda memilih adapter production secara sadar alih-alih mengandalkan penyimpanan memori.

### 1.1 Hukum Conway dan konteks organisasi

Pemilihan framework tidak pernah terjadi di ruang hampa. Jika perusahaan sudah memiliki lima tim platform yang mengoperasikan klaster OpenShift, SOP audit JVM, pustaka kriptografi teruji, dan insiden runbook berbasis metrik Micrometer, memaksa satu proyek baru memakai NestJS hanya karena "startup lain cepat" justru menciptakan pulau operasional baru (operational island). Sebaliknya, tim berisi empat engineer full-stack yang terbiasa membangun Next.js dan Prisma akan kehilangan minggu-minggu krusial jika tiba-tiba harus mengelola lifecycle Hibernate, Maven multi-module, dan tuning G1GC tanpa ada satu pun senior Java di tim.

Gunakan pohon keputusan berikut sebagai filter awal saat mengevaluasi proyek baru maupun modernisasi sistem lama:

```mermaid
flowchart TD
    S["Mulai: Konteks Proyek Backend"] --> Q1{"Ada standar perusahaan atau integrasi dominan?"}
    Q1 -- "Ekosistem Microsoft, Entra ID, ERP, WCF" --> NET["ASP.NET Core 10 (C# 14)"]
    Q1 -- "Perbankan, Payment Switch, JVM, Batch" --> SB["Spring Boot 4.2 (Java 25)"]
    Q1 -- "Tim Full-stack TS, React, Next, Angular" --> NJ["NestJS 12 (TypeScript 7, Node.js 26)"]
    Q1 -- "Greenfield tanpa batas legacy" --> Q2{"Apa bottleneck atau risiko utama?"}
    Q2 -- "Cold start ketat, RAM kecil, gRPC tinggi" --> NET2["ASP.NET Core 10 atau NestJS Fastify"]
    Q2 -- "Jurnal finansial, batch besar, audit ketat" --> SB2["Spring Boot 4.2 + Virtual Threads"]
    Q2 -- "Time-to-market SaaS + kontrak tipe bersama" --> NJ2["NestJS 12 + Prisma 7"]
```

Diagram di atas sengaja memisahkan pertanyaan **ekosistem organisasi** di atas pertanyaan **fitur teknis**. Dalam praktik konsultasi arsitektur di Indonesia, kegagalan pemilihan stack jauh lebih sering terjadi di cabang pertama (mengabaikan biaya pelatihan dan integrasi eksisting) daripada di cabang kedua. Bahkan ketika Anda membangun proyek greenfield, pastikan Anda memeriksa siapa yang akan memegang pager on-call pukul 02.00 WIB enam bulan setelah rilis pertama. Stack yang tidak bisa di-debug oleh tim operasional saat insiden adalah utang arsitektur yang mahal.

### 1.2 Membedakan proyek greenfield, brownfield, dan hybrid

Pohon keputusan di atas bekerja berbeda pada tiga skenario umum:

- **Proyek greenfield:** Anda memiliki kebebasan memilih baseline runtime, tetapi kebebasan ini justru berbahaya bila memicu analysis paralysis. Pilih berdasarkan profil talenta yang bisa Anda rekrut dalam 60 hari di kota target dan karakteristik beban kerja dominan (I/O-bound, transactional-heavy, CPU-bound, atau batch-heavy).
- **Proyek brownfield (modernisasi legacy):** Di dunia nyata seperti **PT Jati Rekaan Furnitama** yang masih memiliki layanan gudang lama berbasis WCF di .NET Framework, memilih ASP.NET Core 10 untuk backend baru memungkinkan berbagi keahlian C#, model data, dan pola integrasi bertahap lewat YARP (strangler fig). Demikian pula pada **Bank Kenari**, keberadaan sistem JVM dan adapter ISO 8583 membuat Spring Boot 4.2 menjadi pilihan paling rendah risiko.
- **Arsitektur polyglot terarah:** Perusahaan besar sering menggabungkan dua stack—misalnya Spring Boot untuk inti payment ledger dan NestJS untuk Backend-for-Frontend (BFF) atau portal SaaS. Pola ini hanya layak jika perusahaan sudah punya kontrak API ketat (OpenAPI/Protobuf), standar [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry) seragam, dan batas kepemilikan tim yang jelas. Tanpa prasyarat itu, polyglot hanya menggandakan kompleksitas CI/CD dan keamanan supply chain.

### 1.3 Skenario pengecualian: kapan jawaban default harus dibalik

Aturan umum pada pohon keputusan selalu punya pengecualian yang justru menjadi ujian kematangan seorang engineer senior. Berikut tiga situasi nyata saat membalik rekomendasi standar lebih masuk akal:

- **Layanan satelit di sekitar core banking:** Walaupun inti ledger **Bank Kenari (PT Bank Kenari Nusantara)** idealnya berjalan di Spring Boot 4.2, portal analitik marketing internal atau generator dashboard real-time untuk cabang tidak wajib ikut memikul beban JVM jika tim frontend yang memeliharanya sudah kuat di TypeScript. Syarat mutlaknya: layanan satelit itu tidak pernah menulis langsung ke database core banking dan selalu lewat API publik atau event Kafka.
- **Pemrosesan CPU-bound di produk SaaS TypeScript:** **AntreRapi (PT Antre Rapi Nusantara)** tetap tepat memakai NestJS 12 untuk API booking, tenant management, dan webhook. Namun jika fitur masa depan menuntut pemrosesan gambar massal, komputasi optimasi jadwal kompleks untuk ratusan staf secara simultan, atau OCR PDF berat, jangan memaksanya di dalam proses HTTP Node.js 26. Pisahkan tugas itu ke worker khusus—atau jika skalanya benar-benar besar, pertimbangkan service pemroses terpisah di .NET 10 atau Go sambil tetap membiarkan API inti di NestJS.
- **Modul pelaporan bervolume tinggi di ERP:** Di **PT Jati Rekaan Furnitama**, modul transaksional ERP sangat cocok dengan ASP.NET Core 10 dan EF Core 10. Akan tetapi, jika manajemen meminta antarmuka web pelaporan internal cepat yang terhubung dengan ekosistem visualisasi React modern, memisahkan frontend menjadi TypeScript/React yang mengonsumsi kontrak OpenAPI jauh lebih sehat daripada memaksa satu lapisan UI monolitik untuk semua kebutuhan.

---

## 2. Matriks skoring lintas dimensi dan implikasi TCO operasional

Skor bintang di bawah bersifat indikatif (`★` sampai `★★★★★`) dan membandingkan keseimbangan ergonomi, kematangan ekosistem, serta biaya operasional pada konfigurasi default production modern. Angka ini harus dibaca bersama konteks di kolom keterangan, bukan dijumlahkan secara mekanis.

| Kriteria Keputusan | ASP.NET Core 10 (.NET 10) | Spring Boot 4.2 (Java 25) | NestJS 12 (Node.js 26) |
|---|---|---|---|
| **Time-to-Market tim kecil (2–5 engineer)** | ★★★★☆ (Minimal API cepat, tetapi frontend terpisah) | ★★★☆☆ (Boilerplate lebih terstruktur, build lebih berat) | ★★★★★ (Berbagi skema Zod & tipe TS ke frontend) |
| **Skala enterprise multi-tim & modularitas** | ★★★★★ (Project reference, Roslyn analyzer, architecture test) | ★★★★★ (Spring Modulith, ArchUnit, batas package tegas) | ★★★★☆ (Butuh disiplin monorepo & `dependency-cruiser`) |
| **Ekosistem finansial, ISO 8583, batch, & Kafka** | ★★★★☆ (Tangguh, tetapi ekosistem niche perbankan lebih kecil) | ★★★★★ (Standar de facto: Spring Batch, jPOS, HSM) | ★★★☆☆ (Cocok untuk BFF/webhook, bukan core batch raksasa) |
| **Efisiensi RAM & cold start (container / serverless)** | ★★★★★ (Native AOT sangat matang & RSS rendah) | ★★★★☆ (CDS/AOT/GraalVM efektif tetapi butuh tuning ekstra) | ★★★★☆ (Cepat & hemat RAM tanpa proses kompilasi AOT) |
| **Integrasi Microsoft / Entra ID / ERP / Office** | ★★★★★ (SDK first-party paling lengkap dan stabil) | ★★★☆☆ (Didukung lewat OIDC & library pihak ketiga) | ★★★☆☆ (Didukung lewat OIDC & SDK HTTP standar) |
| **Throughput I/O mentah & beban CPU-bound** | ★★★★★ (Kestrel + ThreadPool multi-core efisien) | ★★★★★ (Virtual Threads + JIT panas sangat stabil) | ★★★★☆ (Fastify cepat di I/O; lemah di CPU-bound satu proses) |
| **Ergonomi ORM & query relasional kompleks** | ★★★★★ (LINQ + EF Core 10 kuat untuk domain ERP) | ★★★★☆ (Hibernate/JPA kuat tetapi mudah kena N+1/lazy trap) | ★★★★☆ (Prisma 7 ergonomis; fitur PostgreSQL lanjut butuh SQL manual) |
| **Kesiapan OpenTelemetry bawaan** | ★★★★★ (`System.Diagnostics` + OTel SDK terpadu) | ★★★★★ (`spring-boot-starter-opentelemetry` resmi) | ★★★★☆ (SDK stabil, butuh perhatian urutan bootstrap modul) |
| **Ketersediaan talenta startup di Indonesia** | ★★★☆☆ (Terkonsentrasi di enterprise & software house tertentu) | ★★★★☆ (Banyak di fintech, e-commerce besar, bank digital) | ★★★★★ (Sangat melimpah dari ekosistem JavaScript/TS) |
| **Ketersediaan talenta korporat/perbankan ID** | ★★★★☆ (Manufaktur, logistik, rumah sakit, retail ERP) | ★★★★★ (Bank, BUMN, multifinance, payment gateway) | ★★★☆☆ (Jarang untuk inti transaksi dan batch legacy) |

### 2.1 Total Cost of Ownership (TCO): lebih dari sekadar biaya cloud

Banyak perbandingan di internet hanya menghitung biaya sewa container per bulan. Dalam organisasi nyata, **Total Cost of Ownership (TCO)** didominasi oleh tiga komponen:

1. **Biaya sumber daya manusia (umumnya 60–75% TCO):** Gaji, waktu onboarding engineer baru, waktu debugging insiden, dan kecepatan rilis fitur bisnis. Jika **AntreRapi** memilih ASP.NET Core padahal seluruh empat engineer pendirinya menguasai TypeScript, penghematan \$40/bulan di RAM Cloud Run akan langsung habis dalam dua jam pertama waktu pengembangan yang melambat.
2. **Biaya infrastruktur & kepadatan memori (umumnya 15–25% TCO):** Pada skala puluhan microservice dengan ratusan replica kecil, perbedaan idle RSS 80 MB (.NET / Node.js) dibanding 320 MB (JVM default) mulai terasa nyata di tagihan node Kubernetes atau serverless container. Untuk layanan tunggal berskala besar yang melayani ribuan request per detik dengan sedikit replica gemuk, selisih JVM hampir tidak signifikan dibanding biaya database PostgreSQL dan traffic egress.
3. **Biaya lisensi, audit, dan pemeliharaan dependency (umumnya 5–15% TCO):** Di semua ekosistem, Anda wajib mengaudit lisensi library sebelum menjadikannya standar perusahaan. Di jalur .NET, beberapa library populer seperti MediatR, AutoMapper, MassTransit v9, dan FluentAssertions v8 mengalami perubahan model lisensi komersial sehingga kita tidak memakainya di jalur utama handbook ini (lihat panduan [PANDUAN-PENULISAN.md](../../PANDUAN-PENULISAN.md)). Di ekosistem Java, perhatikan distribusi JDK (OpenJDK/Eclipse Temurin vs Oracle JDK berbayar sesuai skema penggunaan komersial) serta lisensi Oracle Database bila bukan PostgreSQL. Di ekosistem TypeScript/Node.js, risiko terbesar justru supply chain sprawl: pohon `node_modules` yang dalam menuntut lockfile ketat (`pnpm install --frozen-lockfile`), audit kerentanan otomatis, dan disiplin memilih dependency minimal.

### 2.2 Perbedaan perilaku scaling dan database pooling

Satu kesalahpahaman paling mahal di fase desain cloud adalah mengira peningkatan throughput API otomatis terselesaikan oleh runtime. Ketika aplikasi Anda melakukan scale-out dari 2 pod menjadi 40 pod (atau 40 instance Cloud Run di GCP), masalah pertama yang meledak biasanya bukan CPU container melainkan **exhaustion koneksi PostgreSQL**:

- Pada **ASP.NET Core 10**, driver `Npgsql` default membuka pool hingga 100 koneksi per proses. Tanpa batas eksplisit `Maximum Pool Size`, 20 replica dapat meminta hingga 2.000 koneksi ke PostgreSQL.
- Pada **Spring Boot 4.2**, [HikariCP](../../05-lampiran/glosarium.md#hikaricp) memiliki default `maximumPoolSize=10`. Angka ini jauh lebih konservatif dibanding `Npgsql`, namun 40 replica tetap membuka 400 koneksi sekaligus—dan dengan virtual threads yang mampu menerima ribuan request paralel, request yang tidak kebagian koneksi akan mengantre di pool hingga `connectionTimeout` (default 30 detik).
- Pada **NestJS 12 (Node.js 26)**, setiap instance `pg` `Pool` (atau Prisma driver adapter) memiliki batas koneksi default per proses. Di lingkungan Cloud Run + Cloud SQL seperti arsitektur produksi [modul 46 NestJS](../../03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md), Anda wajib memahami fakta krusial berikut: **Cloud SQL Auth Proxy bukan connection pooler**. Ia hanya menyediakan tunnel TLS terenkripsi dan autentikasi IAM ke instance Cloud SQL. Untuk menekan jumlah koneksi fisik ke PostgreSQL saat autoscaling tajam, Anda tetap membutuhkan pooler eksternal seperti PgBouncer atau mekanisme pooling terkelola yang sesuai dengan mode transaksi (perhatikan juga kompatibilitas prepared statement dan `SET LOCAL` untuk [Row-Level Security](../../05-lampiran/glosarium.md#row-level-security) saat memakai transaction pooling).

### 2.3 Operasional harian: testing, container image, dan diagnostic tooling

Keputusan stack tidak berhenti saat fitur pertama lolos code review; tim Anda akan hidup bertahun-tahun dengan kecepatan build CI, ukuran image container, serta kualitas tool diagnostik ketika insiden memory leak atau CPU spike terjadi di production. Perbandingan berikut merangkum pengalaman operasional nyata dari ketiga track (baca juga pembahasan keamanan dan strategi testing di [P07 Security & testing](../P07-security-dan-testing/README.md)):

| Dimensi Operasional | ASP.NET Core 10 (.NET 10) | Spring Boot 4.2 (Java 25) | NestJS 12 (Node.js 26) |
|---|---|---|---|
| **Integration test & DB nyata** | `WebApplicationFactory<Program>` + Testcontainers PostgreSQL | `@SpringBootTest` + Testcontainers (`@ServiceConnection`) | Supertest + `@nestjs/testing` + Testcontainers PostgreSQL |
| **Container base image production** | `aspnet:10.0-noble-chiseled` (tanpa shell, sangat kecil) | Distroless / Eclipse Temurin JRE minimal + layer jar | `node:26-slim` atau distroless + non-root user + `pnpm` prod |
| **Tool profiling & dump insiden** | `dotnet-counters`, `dotnet-trace`, `dotnet-dump`, `dotnet-gcdump` | `jcmd`, Java Flight Recorder (JFR), VisualVM, async-profiler | `node --heap-prof`, `--cpu-prof`, Clinic.js, metrik `perf_hooks` |
| **Biaya build CI dingin** | Cepat–sedang; Restore NuGet ter-cache rapi | Sedang–lambat; Maven/Gradle dependency & plugin berat | Cepat; namun `node_modules` besar tanpa store cache `pnpm` |
| **Kematangan migrasi skema DB** | EF Core Migrations (otomatis atau script idempotent SQL) | Flyway / Liquibase (standar audit SQL eksplisit per versi) | Prisma Migrate + SQL kustom untuk fitur lanjut PostgreSQL |

Perhatikan juga perbedaan gaya penulisan test antar-ekosistem. Di ASP.NET Core 10, kombinasi `WebApplicationFactory` dan `TimeProvider` tiruan memungkinkan Anda menguji seluruh middleware pipeline, autentikasi, dan validasi Problem Details (RFC 9457) tanpa membuka socket jaringan eksternal. Di Spring Boot 4.2, anotasi `@ServiceConnection` mengurangi boilerplate konfigurasi URL Testcontainers, tetapi Anda tetap wajib waspada terhadap context caching Spring test: membuat terlalu banyak kombinasi `@MockitoBean` berbeda antar-class test akan memaksa Spring Boot me-restart `ApplicationContext` berkali-kali dan menggandakan durasi CI. Di NestJS 12, Vitest 5 atau runner berbasis SWC mempercepat eksekusi unit test secara drastis, namun Anda wajib tetap menjalankan suite integration test terpisah terhadap PostgreSQL nyata (bukan hanya mock repository) untuk membuktikan exclusion constraint, advisory lock, dan policy RLS benar-benar bekerja.

---

## 3. Anatomi keputusan produksi: kode berdampingan lintas tiga capstone

Diskusi arsitektur baru benar-benar tajam ketika kita melihat bagaimana keputusan framework memengaruhi kode sehari-hari. Pada bagian ini, kita membandingkan dua masalah nyata yang harus diselesaikan di ketiga capstone: **keamanan transaksi uang di bawah concurrency** dan **kesiapan produksi untuk observability serta pergantian adapter**. Seluruh cuplikan di bawah selaras dengan baseline versi dan domain fiktif repository ini (**PT Jati Rekaan Furnitama**, **Bank Kenari (PT Bank Kenari Nusantara)**, dan **AntreRapi (PT Antre Rapi Nusantara)**).

### 3.1 Batas transaksi, presisi uang, dan kontrol concurrency

Di **PT Jati Rekaan Furnitama** (ASP.NET Core 10), pemesanan material manufaktur wajib memakai tipe `decimal`, menjaga saldo stok tidak pernah negatif, dan mengelola concurrency secara eksplisit melalui optimistic concurrency token (`RowVersion` / `xmin`) atau row lock. Di **Bank Kenari** (Spring Boot 4.2), transfer intrabank harus mengunci kedua rekening dalam **urutan `account_number` menaik** (`SELECT ... FOR UPDATE`) agar dua transfer berlawanan arah (A ke B dan B ke A) tidak saling deadlock, memakai `BigDecimal` dengan pembulatan eksplisit, serta mencatat jurnal double-entry. Di **AntreRapi** (NestJS 12), pembuatan booking memakai satuan rupiah utuh `bigint` dan tidak boleh mengandalkan `if (slotTersedia)` di memori aplikasi—database harus menjadi penjaga terakhir lewat `pg_advisory_xact_lock` atau PostgreSQL `EXCLUDE USING gist` (lihat perbandingan detail di [P05 Data access & ORM](../P05-data-access-dan-orm/README.md) dan [P06 Model concurrency](../P06-model-concurrency/README.md)).

Perhatikan perbedaan gaya, jaminan tipe, dan titik rawan pada ketiga implementasi berikut:

```csharp
// File: src/MiniErp.Inventory/Application/StockReservationService.cs
// Contoh perbandingan arsitektural (mengacu pola modul 25 ASP.NET Core)
namespace MiniErp.Inventory.Application;

public sealed class StockReservationService(
    MiniErpDbContext db,
    TimeProvider clock)
{
    public async Task<ReservationResult> ReserveAsync(
        Guid warehouseId,
        Guid itemId,
        decimal quantity,
        string idempotencyKey,
        CancellationToken ct)
    {
        if (quantity <= 0m)
            throw new InvalidOperationException("Jumlah reservasi harus lebih dari nol.");

        await using var tx = await db.Database.BeginTransactionAsync(ct);

        // Kunci baris stok agar dua WO/SO paralel tidak over-reserve
        var stock = await db.StockBalances
            .FromSqlInterpolated($"""
                SELECT * FROM stock_balances
                WHERE warehouse_id = {warehouseId} AND item_id = {itemId}
                FOR UPDATE
                """)
            .SingleOrDefaultAsync(ct)
            ?? throw new KeyNotFoundException("Saldo stok tidak ditemukan.");

        if (stock.AvailableQuantity < quantity)
            return ReservationResult.Insufficient(stock.AvailableQuantity);

        var reservation = StockReservation.Create(
            warehouseId, itemId, quantity, idempotencyKey, clock.GetUtcNow());

        stock.Reserve(quantity);
        db.StockReservations.Add(reservation);

        await db.SaveChangesAsync(ct);
        await tx.CommitAsync(ct);

        return ReservationResult.Reserved(reservation.Id);
    }
}
```

```java
// File: src/main/java/com/example/corebanking/transaction/TransferService.java
// Contoh perbandingan arsitektural (mengacu pola BR-01, BR-04, BR-11 Bank Kenari)
package com.example.corebanking.transaction;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransferService {

    private final AccountRepository accountRepository;
    private final JournalService journalService;
    private final Clock clock;

    public TransferService(
            AccountRepository accountRepository,
            JournalService journalService,
            Clock clock) {
        this.accountRepository = accountRepository;
        this.journalService = journalService;
        this.clock = clock;
    }

    @Transactional
    public TransferReceipt transferIntrabank(
            String fromAccountNo, String toAccountNo, BigDecimal rawAmount, String idempotencyKey) {
        BigDecimal amount = rawAmount.setScale(2, RoundingMode.HALF_UP);
        if (amount.signum() <= 0 || fromAccountNo.equals(toAccountNo)) {
            throw new IllegalArgumentException("Nominal atau rekening tujuan tidak valid.");
        }

        // Urutan lock deterministik naik untuk mencegah deadlock A->B dan B->A
        List<String> ordered = List.of(fromAccountNo, toAccountNo).stream().sorted().toList();
        var locked = accountRepository.findAllByAccountNumberForUpdate(ordered);
        var source = locked.stream().filter(a -> a.number().equals(fromAccountNo)).findFirst().orElseThrow();
        var target = locked.stream().filter(a -> a.number().equals(toAccountNo)).findFirst().orElseThrow();

        source.ensureCanDebit(amount);
        source.debit(amount);
        target.credit(amount);

        return journalService.postIntrabank(source, target, amount, idempotencyKey, clock.instant());
    }
}
```

```typescript
// File: src/booking/pg-booking.repository.ts
// Contoh perbandingan arsitektural (mengacu pola pg-capstone.repository.ts AntreRapi)
import type { Pool } from 'pg';

export interface CreateBookingCommand {
  readonly tenantId: string;
  readonly staffId: string;
  readonly startsAtIso: string;
  readonly blockedUntilIso: string;
  readonly priceIdr: bigint;
  readonly idempotencyKey: string;
}

export class PgBookingRepository {
  constructor(private readonly pool: Pool) {}

  async createBooking(cmd: CreateBookingCommand): Promise<{ id: string; replayed: boolean }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // Wajib set tenant context lokal transaksi agar RLS tidak bocor antar-request pool
      await client.query(`SELECT set_config('app.tenant_id', $1, true)`, [cmd.tenantId]);
      // Advisory lock transaksi mencegah dua request idempotency sama melaju bersamaan
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `${cmd.tenantId}:${cmd.idempotencyKey}`,
      ]);

      const existing = await client.query<{ id: string }>(
        `SELECT id FROM booking WHERE tenant_id = $1 AND idempotency_key = $2`,
        [cmd.tenantId, cmd.idempotencyKey],
      );
      if (existing.rows[0]) {
        await client.query('COMMIT');
        return { id: existing.rows[0].id, replayed: true };
      }

      // Database tetap menegakkan EXCLUDE USING gist (BR-10) -> error 23P01 jika slot bentrok
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO booking (tenant_id, staff_id, starts_at, blocked_until, price_idr, idempotency_key)
         VALUES ($1, $2, $3::timestamptz, $4::timestamptz, $5, $6)
         RETURNING id`,
        [cmd.tenantId, cmd.staffId, cmd.startsAtIso, cmd.blockedUntilIso, cmd.priceIdr.toString(), cmd.idempotencyKey],
      );

      await client.query('COMMIT');
      return { id: inserted.rows[0].id, replayed: false };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
```

Cermati apa yang diungkapkan ketiga cuplikan di atas terhadap keputusan pemilihan stack:

- **ASP.NET Core 10** sangat nyaman saat domain Anda kaya operasi relasional: `FromSqlInterpolated` secara otomatis mengubah interpolasi menjadi SQL parameterized (bebas SQL injection), `TimeProvider` bawaan BCL mempermudah pengujian waktu, dan `decimal` menjadi tipe warga kelas satu di C# sehingga aritmetika keuangan ERP terbaca natural.
- **Spring Boot 4.2** menyembunyikan `BEGIN`/`COMMIT`/`ROLLBACK` di balik proxy AOP `@Transactional`. Ini membuat kode bisnis `TransferService` sangat ringkas, tetapi menuntut pemahaman mendalam tentang mekanisme proxy (lihat [P03 DI dan lifecycle](../P03-dependency-injection-dan-lifecycle/README.md)): pemanggilan method `@Transactional` dari dalam class yang sama (self-invocation) akan melewati proxy dan menghilangkan batas transaksi secara diam-diam!
- **NestJS 12** memaksa kita paling eksplisit ketika keluar dari fitur dasar ORM. Anda memperoleh kendali penuh atas `set_config('app.tenant_id', ..., true)` untuk RLS dan `pg_advisory_xact_lock`, tetapi **setiap lupa memanggil `client.release()` di blok `finally`** atau lupa `ROLLBACK` akan membocorkan koneksi pool atau meninggalkan transaksi menggantung (`idle in transaction`). Selain itu, `bigint` tidak otomatis bisa di-serialisasi `JSON.stringify`, sehingga DTO keluar wajib mengonversinya secara eksplisit ke string atau format kontrak API.

### 3.2 Observability dan batas tegas adapter in-memory vs production

Kesalahan berulang saat membangun proyek modular adalah mengaburkan kode pengujian dengan kode production. Di **AntreRapi**, modul pembelajaran lokal dan test unit cepat sering memakai implementasi `InMemory*` (misalnya `InMemoryIdempotencyStore` atau `InMemoryEventBus`) agar bisa berjalan tanpa Docker. Namun di production, adapter tersebut **harus** diganti dengan implementasi nyata berbasis `pg` (PostgreSQL), `ioredis` (Redis), atau `@nats-io/jetstream` (NATS JetStream) yang tahan restart pod dan bekerja konsisten lintas replica.

Di sisi observability, ketiga stack modern sama-sama mengadopsi [OpenTelemetry](../../05-lampiran/glosarium.md#opentelemetry) sebagai standar terbuka untuk traces, metrics, dan logs. Perbedaannya terlihat pada cara kita merangkai instrumentasi dan readiness check:

```csharp
// File: src/MiniErp.Api/Program.cs (potongan konfigurasi observability)
// ASP.NET Core 10 menyatukan ActivitySource/Meter BCL dengan OpenTelemetry SDK
builder.Services.AddOpenTelemetry()
    .WithTracing(tracing => tracing
        .AddAspNetCoreInstrumentation()
        .AddHttpClientInstrumentation()
        .AddOtlpExporter())
    .WithMetrics(metrics => metrics
        .AddAspNetCoreInstrumentation()
        .AddRuntimeInstrumentation()
        .AddOtlpExporter());

builder.Services.AddHealthChecks()
    .AddNpgSql(builder.Configuration.GetConnectionString("Default")!, tags: ["ready"]);

var app = builder.Build();
app.MapHealthChecks("/health/live", new() { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new() { Predicate = c => c.Tags.Contains("ready") });
```

```yaml
# File: src/main/resources/application.yml (potongan Spring Boot 4.2 + Java 25)
# Menggunakan starter resmi spring-boot-starter-opentelemetry
spring:
  threads:
    virtual:
      enabled: true
management:
  endpoints:
    web:
      exposure:
        include: health,prometheus
  endpoint:
    health:
      probes:
        enabled: true
  opentelemetry:
    tracing:
      export:
        otlp:
          endpoint: ${OTEL_EXPORTER_OTLP_ENDPOINT:http://localhost:4318/v1/traces}
```

```typescript
// File: src/infrastructure/adapter-registry.module.ts
// Contoh eksplisit mencegah adapter InMemory* lolos ke lingkungan production
import { Module, type Provider } from '@nestjs/common';
import { Pool } from 'pg';
import Redis from 'ioredis';
import { connect, type JetStreamClient } from '@nats-io/jetstream';

export const EVENT_BUS = Symbol('EVENT_BUS');
export const CACHE_CLIENT = Symbol('CACHE_CLIENT');

const cacheProvider: Provider = {
  provide: CACHE_CLIENT,
  useFactory: () => {
    const isProd = process.env.NODE_ENV === 'production';
    const redisUrl = process.env.REDIS_URL;
    if (isProd && !redisUrl) {
      throw new Error('REDIS_URL wajib di production; adapter InMemory* dilarang.');
    }
    return redisUrl ? new Redis(redisUrl) : createInMemoryCacheForTest();
  },
};

const pgPoolProvider: Provider = {
  provide: Pool,
  useFactory: () => new Pool({ connectionString: process.env.DATABASE_URL, max: 10 }),
};

// JetStream produksi di-inject via factory async agar consumer durable dan idempotent
const jetStreamProvider: Provider = {
  provide: EVENT_BUS,
  useFactory: async (): Promise<JetStreamClient | unknown> => {
    const natsUrl = process.env.NATS_URL;
    if (process.env.NODE_ENV === 'production' && !natsUrl) {
      throw new Error('NATS_URL wajib di production; tidak boleh fallback ke EventEmitter.');
    }
    if (!natsUrl) return createInMemoryBusForTest();
    const nc = await connect({ servers: natsUrl });
    return nc.jetstream();
  },
};

@Module({
  providers: [pgPoolProvider, cacheProvider, jetStreamProvider],
  exports: [pgPoolProvider, cacheProvider, jetStreamProvider],
})
export class AdapterRegistryModule {}

function createInMemoryCacheForTest(): unknown {
  return new Map<string, string>();
}
function createInMemoryBusForTest(): unknown {
  return { publish: () => undefined };
}
```

> [!NOTE]
> Cuplikan `adapter-registry.module.ts` di atas bersifat ilustratif untuk memperlihatkan pola fail-fast pada pemilihan adapter; di implementasi nyata Anda perlu menyertakan lifecycle shutdown (`OnModuleDestroy`) untuk memanggil `pool.end()`, `redis.quit()`, dan `nc.drain()` agar graceful shutdown Kubernetes berjalan bersih tanpa memutus transaksi aktif.

Perbandingan ini memperlihatkan kekuatan masing-masing platform pada operasi production. Spring Boot 4.2 menawarkan konfigurasi deklaratif paling ringkas lewat `spring-boot-starter-opentelemetry` dan `spring.threads.virtual.enabled=true` (lihat detail di [modul 44 Spring Boot](../../02-spring-boot/bagian-5-devops/44-observability/README.md)). ASP.NET Core 10 mengintegrasikan observability langsung di level BCL (`ActivitySource`, `Meter`) tanpa proxy runtime tambahan (lihat [modul 44 ASP.NET Core](../../01-aspnet-core/bagian-5-devops/44-observability/README.md)). Sementara itu, NestJS 12 menuntut kedisiplinan arsitektur pada layer DI agar fallback ke `InMemory*` tidak pernah menyelinap ke production ketika environment variable lupa diisi.

### 3.3 Evolusi arsitektur: dari monolith ke modular monolith hingga service terpisah

Ketiga track di handbook ini mendorong jalur evolusi yang sama: mulai dari monolith bersih, rapikan batas domain menjadi [modular monolith](../../05-lampiran/glosarium.md#modular-monolith), lalu ekstrak satu atau dua bounded context hanya ketika alasan scaling, isolasi kegagalan, atau otonomi tim benar-benar terbukti. Jangan melompat langsung ke microservices di hari pertama.

```mermaid
flowchart LR
    M1["Tahap 1: Monolith Modular"] --> M2["Tahap 2: Batas Impor Ketat"]
    M2 --> E1["ASP.NET Core: Architecture Test + Project Refs"]
    M2 --> E2["Spring Boot: Spring Modulith + ArchUnit"]
    M2 --> E3["NestJS: dependency-cruiser + Monorepo"]
    E1 --> G{"Butuh scaling atau isolasi terpisah?"}
    E2 --> G
    E3 --> G
    G -- "Belum" --> KEEP["Pertahankan Modular Monolith + Outbox"]
    G -- "Ya" --> EXT["Ekstrak 1 Service (gRPC / Kafka / NATS JetStream)"]
```

Mekanisme penegakan batas impor inilah yang membedakan ketiga ekosistem saat tim membesar:

- **ASP.NET Core 10** dapat memisahkan setiap modul sebagai `.csproj` terpisah dengan visibilitas `internal` dan NetArchTest di pipeline CI, sebagaimana dibahas di [modul 37 ASP.NET Core](../../01-aspnet-core/bagian-4-arsitektur/37-modular-monolith/README.md).
- **Spring Boot 4.2** memiliki **Spring Modulith** yang memverifikasi ketergantungan antar-package saat unit test dan bahkan menyediakan event publication registry berbasis database untuk [outbox pattern](../../05-lampiran/glosarium.md#outbox-pattern), dibahas di [modul 37 Spring Boot](../../02-spring-boot/bagian-4-arsitektur/37-modular-monolith/README.md).
- **NestJS 12** mengandalkan aturan statis `dependency-cruiser` atau workspace monorepo (lihat [modul 37 NestJS](../../03-nestjs/bagian-4-arsitektur/37-modular-monolith/README.md)) karena di TypeScript file apa pun tetap bisa diimpor lewat relative path kecuali ada lint/build gate yang memblokirnya di CI.

Kegagalan paling mahal saat mengekstrak service terlalu dini adalah terciptanya distributed monolith: beberapa container terpisah yang tetap harus di-deploy bersamaan, berbagi tabel database yang sama, dan saling memanggil sinkron berlapis sehingga latensi p99 berlipat ganda. Di ketiga capstone, kita sengaja menahan ekstraksi sampai ada bukti operasional konkret. Pada **PT Jati Rekaan Furnitama**, modul Inventory baru diekstrak lewat gRPC karena menjadi satu-satunya pemilik mutasi stok dan perlu diskalakan terpisah saat jam sibuk gudang. Pada **Bank Kenari**, proses notifikasi dan deteksi fraud hanya membaca event Kafka sehingga tidak boleh mengganggu latensi transfer inti. Pada **AntreRapi**, layanan `notification-service` dan `billing-service` berkomunikasi lewat NATS JetStream dengan consumer idempotent agar kegagalan gateway WhatsApp tidak memblokir pembuatan booking baru.

---

## 4. Studi kasus Indonesia, failure modes, dan jebakan keputusan

Tabel dan uraian berikut memetakan enam konteks produk yang paling sering muncul di industri Indonesia ke rekomendasi stack beserta kompromi yang wajib Anda terima sejak awal.

### 4.1 Enam studi kasus domain Indonesia

1. **Bank digital / core banking / payment switch (contoh: Bank Kenari — PT Bank Kenari Nusantara):**
   - **Rekomendasi:** **Spring Boot 4.2 (Java 25)**.
   - **Alasan:** Integrasi ekosistem BI-FAST, Open API SNAP BI, ISO 8583 (jPOS), HSM, dan Spring Batch untuk EOD akrual bunga serta rekonsiliasi buku besar (lihat [modul 50 Spring Boot](../../02-spring-boot/bagian-7-topik-khusus/50-spring-batch-lanjutan/README.md)). Selain itu, ketersediaan senior engineer perbankan dan auditor JVM di Indonesia sangat tinggi.
   - **Kompromi:** Footprint memori awal lebih besar dan wajib menyetel warm-up, readiness probe, serta tuning GC/heap (lihat [modul 52 Spring Boot](../../02-spring-boot/bagian-7-topik-khusus/52-jvm-internals-dan-troubleshooting-production/README.md)).

2. **ERP manufaktur, gudang multi-lokasi, dan e-Faktur CoreTax (contoh: PT Jati Rekaan Furnitama):**
   - **Rekomendasi:** **ASP.NET Core 10 (C# 14, .NET 10)**.
   - **Alasan:** Kekuatan LINQ + EF Core 10 untuk query inventaris, BOM multi-level, three-way match, dan moving average costing; integrasi mulus dengan Microsoft Entra ID, SQL Server maupun PostgreSQL, serta jalur modernisasi mulus dari layanan lama WCF di .NET Framework. Stabilitas rilis LTS dan tooling .NET Aspire ([modul 51 ASP.NET Core](../../01-aspnet-core/bagian-7-topik-khusus/51-aspire-lanjutan-dan-cloud-native-dotnet/README.md)) mempercepat operasi tim menengah.
   - **Kompromi:** Tim frontend biasanya terpisah memakai TypeScript (React/Angular), sehingga kontrak API wajib dijaga lewat OpenAPI code generation otomatis agar tipe tidak menyimpang.

3. **SaaS multi-tenant B2B untuk UMKM jasa / klinik / booking (contoh: AntreRapi — PT Antre Rapi Nusantara):**
   - **Rekomendasi:** **NestJS 12 (TypeScript 7, Node.js 26)**.
   - **Alasan:** Tim kecil bisa berbagi model validasi Zod, enum status, dan formatter waktu lintas frontend React/Next.js dan backend NestJS. Beban dominan I/O-bound (pencarian slot, webhook payment gateway, pengingat WhatsApp, WebSocket/SSE dashboard) cocok dengan model event loop Node.js 26 dan hemat memori di serverless Cloud Run ([modul 53 NestJS](../../03-nestjs/bagian-7-topik-khusus/53-serverless-nestjs/README.md)). Isolasi data per tenant ditegakkan lewat PostgreSQL RLS ([modul 50 NestJS](../../03-nestjs/bagian-7-topik-khusus/50-multi-tenancy-lanjutan/README.md)).
   - **Kompromi:** Wajib disiplin memisahkan komputasi berat (ekspor PDF/CSV raksasa, embedding AI, manipulasi gambar) ke worker terpisah atau queue BullMQ agar event loop tidak macet.

4. **API aggregator logistik dan e-commerce bertraffic tinggi (I/O murni, latensi ketat):**
   - **Rekomendasi:** **ASP.NET Core 10 Minimal API (JIT/Native AOT)** atau **NestJS 12 dengan adapter Fastify**.
   - **Alasan:** Keduanya menghadirkan startup sub-detik, penggunaan RAM rendah untuk horizontal scaling agresif saat flash sale/Harbolnas, dan serialisasi JSON cepat. Pilih ASP.NET Core bila ada komponen CPU-bound atau gRPC internal berat; pilih NestJS Fastify bila tim sudah 100% TypeScript dan beban murni orkestrasi HTTP/Redis.

5. **Platform integrasi kesehatan (SATUSEHAT FHIR R4 / BPJS VClaim):**
   - **Rekomendasi:** **ASP.NET Core 10** (jika rumah sakit sudah berbasis Windows/.NET/HIS lama) atau **Spring Boot 4.2** (jika dikelola konsorsium healthtech atau platform nasional).
   - **Alasan:** Keduanya matang untuk validasi skema JSON/FHIR ketat, enkripsi data sensitif sesuai UU PDP, audit trail append-only, serta retry queue dengan circuit breaker saat endpoint eksternal mengalami gangguan.

6. **Portal BFF & orkestrasi webhook pihak ketiga (Midtrans/Xendit/WhatsApp) di atas core lama:**
   - **Rekomendasi:** **NestJS 12 (Node.js 26)** bila terhubung ke banyak kanal webhook dan UI real-time.
   - **Alasan:** Kecepatan iterasi adapter JSON dan penanganan asynchronous sangat kuat, asalkan verifikasi signature dijalankan secara constant-time (`crypto.timingSafeEqual`) dan pemrosesan lanjutan dilempar ke broker nyata (NATS JetStream / RabbitMQ / BullMQ), bukan dieksekusi di memori proses HTTP.

### 4.2 Failure modes nyata dan miskonsepsi teknis yang wajib dihindari

Tabel berikut merangkum kegagalan production yang sering terjadi akibat salah kaprah memahami perilaku dasar ketiga stack maupun infrastruktur pendukungnya:

| Failure Mode / Miskonsepsi | Akar Masalah Teknis | Dampak di Production | Mitigasi Wajib |
|---|---|---|---|
| **Event loop freeze di Node.js 26** | Regex backtracking, `JSON.parse` payload puluhan MB, atau enkripsi sinkron di request handler ([modul 51 NestJS](../../03-nestjs/bagian-7-topik-khusus/51-nodejs-internals/README.md)) | Semua request lain di proses yang sama ikut timeout meski CPU total container terlihat rendah | Pindahkan pekerjaan CPU-bound ke `worker_threads` atau job queue terpisah; pantau event loop lag |
| **Adapter `InMemory*` lolos ke production** | Fallback diam-diam saat env var Redis/NATS kosong di modul DI NestJS atau profile Spring salah | Idempotency hilang saat pod restart; event tidak terkirim ke replica lain | Terapkan fail-fast validasi env saat startup; pisahkan wiring test dan production secara tegas |
| **Menganggap CORS sebagai keamanan API** | [CORS](../../05-lampiran/glosarium.md#cors) hanya ditegakkan oleh **browser** untuk membatasi JavaScript lintas origin | `curl`, Postman, dan bot tetap bebas memanggil endpoint jika tidak ada autentikasi/otorisasi server | Wajib terapkan JWT/API key, RBAC/ABAC, dan rate limiting di server untuk setiap endpoint sensitif |
| **Menganggap Cloud SQL Auth Proxy sebagai pooler** | Auth Proxy hanya melakukan tunnel TLS + IAM auth, bukan multiplexing koneksi PostgreSQL | Autoscaling Cloud Run/K8s menghabiskan `max_connections` PostgreSQL dan memicu error `too many clients` | Atur batas pool per replica (`max`/`Maximum Pool Size`/`maximumPoolSize`) dan tambahkan PgBouncer/pooler bila perlu |
| **Pinning & exhaustion HikariCP pada Virtual Threads** | Ribuan virtual thread bebas masuk paralel, tetapi semuanya memperebutkan 10 koneksi HikariCP atau memanggil `synchronized` lama (pra-JDK 24) | Lonjakan latensi p99 dan `SQLTransientConnectionException` meski CPU rendah | Gunakan Java 25 (JEP 491), jaga transaksi `@Transactional` sependek mungkin, pisahkan HTTP call keluar dari blok transaksi DB |
| **Kegagalan Native AOT akibat reflection tersembunyi** | Library serialisasi, validator, atau mapper yang memindai tipe secara dinamis saat runtime di .NET 10 | Build sukses di JIT lokal, tetapi crash `MissingMetadataException` atau properti kosong setelah `PublishAot=true` | Gunakan `System.Text.Json` Source Generator, DI eksplisit, dan jalankan integration test langsung terhadap binary AOT hasil publish |
| **Self-invocation `@Transactional` / `async` void** | Spring AOP tidak mencegat panggilan `this.method()`, sedangkan C# `async void` tidak bisa di-`await` | Perubahan database setengah jalan (partial commit) atau crash proses tanpa tertangkap exception handler | Ekstrak method transaksional ke bean terpisah (Spring) dan selalu kembalikan `Task`/`Task<T>` (C#) |

> [!IMPORTANT]
> **Di production:** Keputusan memilih framework yang tepat barulah sekitar 20% dari keberhasilan sistem backend. Sisa 80% ditentukan oleh ketepatan desain schema dan index PostgreSQL, kejelasan batas transaksi dan [idempotency](../../05-lampiran/glosarium.md#idempotency), disiplin pemisahan adapter production vs test, cakupan observability (log terstruktur, metric p95/p99, distributed trace), serta keandalan runbook saat terjadi insiden.

> [!WARNING]
> **Jebakan:** Mengganti framework hanya karena tren media sosial (resume-driven development) atau satu hasil benchmark mikro `Hello World` seperti yang kita kritik di [P08](../P08-performa-dan-footprint/README.md). Biaya rewrite penuh sistem production—termasuk regresi aturan bisnis tersembunyi, risiko migrasi data, dan berhentinya inovasi fitur selama 6–18 bulan—hampir selalu jauh lebih mahal daripada memperbaiki query SQL, menambahkan cache Redis yang tepat, atau memisahkan beban CPU-bound di stack yang sudah dikuasai tim.

---

## 5. Pola migrasi, ADR praktis, dan strategi karier T-shaped

Ketika sebuah tim benar-benar harus berpindah stack—misalnya **PT Jati Rekaan Furnitama** memensiunkan layanan gudang WCF lama ke ASP.NET Core 10, atau sebuah startup memutuskan mengekstrak modul billing berbeban berat—hindari pendekatan big-bang rewrite. Gunakan pola **Strangler Fig** dengan reverse proxy (YARP di .NET, Spring Cloud Gateway, atau Nginx/Envoy) untuk mengalihkan traffic per endpoint secara bertahap. Sediakan fase shadow read atau dual verification untuk membandingkan output sistem lama dan baru pada data nyata sebelum mematikan jalur lama. Pastikan setiap keputusan besar itu terdokumentasi rapi dalam satu [ADR](../../05-lampiran/glosarium.md#adr).

### 5.1 Peta cepat: rujukan teknis untuk keputusan kritis

Sebelum mengesahkan sebuah ADR, cek implementasi konkretnya di modul masing-masing track agar estimasi risiko Anda berbasis kode nyata, bukan asumsi brosur vendor:

| Topik Keputusan Kritis | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Transaksi, lock & idempotency** | [Modul 25 .NET](../../01-aspnet-core/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) | [Modul 25 Spring](../../02-spring-boot/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) | [Modul 25 NestJS](../../03-nestjs/bagian-2-fondasi-framework/25-data-access-transaksi-concurrency-dan-idempotency/README.md) |
| **Batas modular monolith** | [Modul 37 .NET](../../01-aspnet-core/bagian-4-arsitektur/37-modular-monolith/README.md) | [Modul 37 Spring](../../02-spring-boot/bagian-4-arsitektur/37-modular-monolith/README.md) | [Modul 37 NestJS](../../03-nestjs/bagian-4-arsitektur/37-modular-monolith/README.md) |
| **OpenTelemetry & readiness probe** | [Modul 44 .NET](../../01-aspnet-core/bagian-5-devops/44-observability/README.md) | [Modul 44 Spring](../../02-spring-boot/bagian-5-devops/44-observability/README.md) | [Modul 44 NestJS](../../03-nestjs/bagian-5-devops/44-observability/README.md) |
| **Deploy cloud & operasi production** | [Modul 46 .NET](../../01-aspnet-core/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) | [Capstone Bank Kenari](../../02-spring-boot/capstone-core-banking/README.md) | [Modul 46 NestJS](../../03-nestjs/bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) |
| **Spesifikasi lengkap capstone** | [PT Jati Rekaan Furnitama](../../01-aspnet-core/capstone-erp-manufaktur/README.md) | [Bank Kenari](../../02-spring-boot/capstone-core-banking/README.md) | [AntreRapi](../../03-nestjs/capstone-saas-booking/README.md) |

### 5.2 Struktur ADR ringkas untuk keputusan pemilihan stack

ADR yang baik tidak melebihi satu sampai dua halaman, ditulis sebelum kode utama dimulai, dan menyimpan alasan yang jujur (termasuk kelemahan opsi yang dipilih) agar engineer baru satu tahun kemudian tidak mengulang perdebatan yang sama. Berikut templat ringkas yang bisa Anda salin ke folder `docs/adr/` di proyek mana pun:

```markdown
# ADR-001: Pemilihan Backend Stack untuk [Nama Produk]

- **Status:** Proposed | Accepted | Superseded
- **Tanggal:** 2026-12-23
- **Pengambil keputusan:** [Tech Lead, Architect, Engineering Manager]

## Konteks dan batasan
- Domain bisnis utama dan regulasi wajib (mis. UU PDP, audit keuangan, SLA 99,9%).
- Jumlah dan profil keahlian tim saat ini serta target rekrutmen 6–12 bulan.
- Integrasi wajib (ERP eksisting, payment gateway, BI-FAST, SSO Entra ID/Keycloak).
- Target infrastruktur & batas biaya bulanan awal.

## Opsi yang dipertimbangkan
1. **ASP.NET Core 10 (C# 14, .NET 10):** kelebihan & kekurangan spesifik proyek ini.
2. **Spring Boot 4.2 (Java 25):** kelebihan & kekurangan spesifik proyek ini.
3. **NestJS 12 (TypeScript 7, Node.js 26):** kelebihan & kekurangan spesifik proyek ini.

## Keputusan
Stack terpilih beserta alasan paling menentukan (maksimal 3 poin utama).

## Konsekuensi dan mitigasi risiko
- Trade-off negatif yang secara sadar diterima.
- Rencana mitigasi teknis (mis. pooler DB, worker terpisah untuk CPU-bound, batas lisensi).
- Pemicu evaluasi ulang (kondisi konkret kapan keputusan ini perlu ditinjau ulang).
```

### 5.3 Strategi karier: pola engineer "T-Shaped"

Menyelesaikan perbandingan lintas tiga stack di handbook ini bukan berarti Anda harus memasang label "ahli ASP.NET Core, Spring Boot, dan NestJS" secara bersamaan di CV. Perekrut senior dan tech lead justru lebih percaya pada pola **T-shaped engineer**:

- **Kedalaman vertikal (1 stack utama):** Kuasai satu stack hingga level production lengkap—termasuk Bagian I–VII dan seluruh milestone capstone M1–M5. Anda harus mampu menjelaskan mengapa p99 melonjak, membaca thread dump / heap profile / flamegraph, mengonfigurasi [connection pooling](../../05-lampiran/glosarium.md#connection-pooling), mengamankan CI/CD, dan melakukan rollback migrasi database tanpa panik.
- **Keluasan horizontal (2 stack pendamping):** Gunakan `P01`–`P09` dan Bagian II–III pada dua stack lainnya agar Anda fasih menerjemahkan konsep (seperti [P02 Rosetta stone](../P02-rosetta-stone/README.md) dan [P04 Request pipeline](../P04-request-pipeline/README.md)), mampu meninjau desain lintas divisi, dan tidak membutuhkan waktu lama bila suatu hari berpindah perusahaan atau bergabung dalam proyek migrasi.

Sebagai panduan praktis bagi pembaca di Indonesia: jika target karier utama Anda adalah bank, BUMN, atau fintech pembayaran besar, jadikan **Spring Boot 4.2 (Java 25)** sebagai batang vertikal. Jika target Anda adalah perusahaan manufaktur, logistik ERP, enterprise Microsoft, atau sistem rumah sakit berskala besar, jadikan **ASP.NET Core 10 (C# 14)** sebagai batang vertikal. Jika target Anda adalah startup SaaS, agensi produk digital, atau peran full-stack dengan kecepatan iterasi tinggi, jadikan **NestJS 12 (TypeScript 7, Node.js 26)** sebagai batang vertikal.

---

## Latihan analisis

1. **Dasar — Audit keputusan stack pada studi kasus Anda:** Pilih satu ide produk backend nyata (misalnya sistem payroll UMKM, platform lelang logistik B2B, atau gateway telemetri IoT gudang dingin). Petakan produk tersebut melalui pohon keputusan di Bagian 1 dan isi matriks skoring dengan bobot yang Anda tentukan sendiri untuk setiap kriteria.
   - *Kriteria selesai:* Dokumen perbandingan memuat minimal 6 kriteria berbobot, total skor terhitung konsisten untuk ASP.NET Core 10, Spring Boot 4.2, dan NestJS 12, serta satu paragraf alasan mengapa pemenang skor belum tentu menang jika profil tim diubah.

2. **Menengah — Tulis ADR-001 lengkap:** Berdasarkan hasil latihan pertama, susun satu ADR menggunakan struktur Bagian 5.2 untuk produk pilihan Anda dengan panjang 1–2 halaman. Cantumkan secara eksplisit risiko lisensi library yang dihindari, strategi koneksi PostgreSQL saat autoscaling (termasuk pembedaan Cloud SQL Auth Proxy vs pooler bila memakai GCP), serta pilihan adapter nyata dibanding `InMemory*`.
   - *Kriteria selesai:* ADR mencakup semua lima bagian templat (`Status/Konteks`, `Opsi`, `Keputusan`, `Konsekuensi dan mitigasi`, serta `Pemicu evaluasi ulang`), menyebutkan versi runtime baseline yang benar, dan menyebut minimal dua failure mode konkret beserta mitigasinya.

3. **Menengah — Tinjauan kegagalan produksi (post-mortem hipotetis):** Pilih salah satu failure mode dari Bagian 4.2 (misalnya CORS disalahpahami sebagai kontrol akses, event loop freeze di Node.js 26, atau `idle in transaction` / exhaustion koneksi pool pada Spring Boot 4.2 atau ASP.NET Core 10). Tulis skenario insiden singkat 10–15 baris yang terjadi di salah satu perusahaan fiktif (**PT Jati Rekaan Furnitama**, **Bank Kenari**, atau **AntreRapi**), lengkap dengan gejala metrik observability yang pertama kali muncul, akar masalah, perbaikan jangka pendek, dan guardrail CI/test agar tidak terulang.
   - *Kriteria selesai:* Skenario memuat gejala konkret (kode HTTP, metrik p95/p99, atau pesan error database), penyebab teknis akurat, dan minimal satu action item otomatis yang dapat diverifikasi di pipeline CI atau test integrasi.

4. **Tantangan — Rencana migrasi bertahap (Strangler Fig) dan peta karier pribadi:** Rancang rencana migrasi 6 bulan untuk memindahkan satu modul berisiko tinggi (misalnya layanan stok gudang legacy atau gateway webhook pembayaran) tanpa downtime ke stack pilihan Anda, lalu tambahkan roadmap belajar 12 minggu dengan pola T-shaped (1 stack utama + 2 stack pendamping).
   - *Kriteria selesai:* Rencana migrasi membagi pekerjaan ke minimal 3 fase (routing proxy, shadow verification, cutover dan decommission) dengan kriteria rollback terukur di tiap fase, dan roadmap belajar menyebut tautan modul spesifik di repository ini sebagai target mingguan.

---

## Ringkasan

- Tidak ada pemenang mutlak di antara ketiga framework: ASP.NET Core 10 (C# 14, .NET 10) unggul pada keterpaduan platform, query EF Core, dan Native AOT; Spring Boot 4.2 (Java 25) unggul pada ekosistem finansial, batch, dan standar enterprise dengan Virtual Threads; NestJS 12 (TypeScript 7, Node.js 26) unggul pada kecepatan kolaborasi full-stack dan beban I/O-bound ringan.
- Pilih stack dengan memprioritaskan ekosistem organisasi, profil keahlian tim, dan kesiapan operasional on-call sebelum mengejar selisih micro-benchmark.
- Di production, keberhasilan sistem lebih banyak ditentukan oleh desain schema PostgreSQL, batas transaksi dan idempotency, ketegasan pemisahan adapter `InMemory*` vs adapter nyata (`pg`, `ioredis`, `@nats-io/jetstream`), serta observability berbasis OpenTelemetry.
- Waspadai asumsi keliru lintas lapisan: CORS hanya perlindungan browser (bukan otorisasi server), Cloud SQL Auth Proxy hanya tunnel TLS/IAM (bukan connection pooler), dan perubahan lisensi library harus selalu diaudit sebelum diadopsi.
- Evolusikan sistem dari monolith menuju modular monolith dengan penegakan batas impor otomatis (NetArchTest / Spring Modulith / `dependency-cruiser`), dan ekstrak service hanya bila ada kebutuhan scaling atau isolasi kegagalan yang terukur.
- Bangun karier dengan pola T-shaped: kuasai satu stack hingga level production penuh dan gunakan dua stack lainnya untuk keluasan desain serta adaptasi lintas tim.
- Langkah selanjutnya: lengkapi persiapan harian dan bank soal interview Anda di [05-lampiran](../../05-lampiran/README.md).

---

## Referensi resmi

- **Microsoft Learn — ASP.NET Core Fundamentals & Minimal APIs:** https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis — rujukan arsitektur, hosting, dan pipeline request ASP.NET Core 10.
- **Microsoft Learn — ASP.NET Core Support for Native AOT:** https://learn.microsoft.com/en-us/aspnet/core/fundamentals/native-aot — batasan reflection, trimming, dan keuntungan cold start Native AOT pada .NET 10.
- **Microsoft Learn — Entity Framework Core Overview:** https://learn.microsoft.com/en-us/ef/core/ — referensi Change Tracker, concurrency token, dan query relasional EF Core.
- **Spring Boot Reference — Observability & OpenTelemetry Support:** https://docs.spring.io/spring-boot/reference/actuator/observability.html — dokumentasi resmi Micrometer, Actuator probes, dan integrasi `spring-boot-starter-opentelemetry`.
- **Spring Framework Reference — Transaction Management:** https://docs.spring.io/spring-framework/reference/data-access/transaction.html — perilaku proxy `@Transactional`, propagasi, dan jebakan self-invocation.
- **Oracle Java 25 — Virtual Threads Guide:** https://docs.oracle.com/en/java/javase/25/core/virtual-threads.html — panduan resmi model concurrency virtual threads di Java 25.
- **OpenJDK JEP 491 — Synchronize Virtual Threads without Pinning:** https://openjdk.org/jeps/491 — spesifikasi teknis penghapusan pinning pada blok `synchronized`.
- **NestJS Documentation — Lifecycle Events & Graceful Shutdown:** https://docs.nestjs.com/fundamentals/lifecycle-events — panduan penutupan bersih resource database, cache, dan broker.
- **Node.js Documentation — Worker Threads & Async Hooks:** https://nodejs.org/api/worker_threads.html — panduan resmi memisahkan beban CPU-bound dari event loop utama.
- **Prisma Documentation — Transactions and Batch Queries:** https://www.prisma.io/docs/orm/prisma-client/queries/transactions — mekanisme transaksi Prisma dan batas penggunaannya bersama SQL PostgreSQL kustom.
- **Google Cloud Documentation — About the Cloud SQL Auth Proxy:** https://cloud.google.com/sql/docs/postgres/sql-proxy — konfirmasi arsitektural bahwa Auth Proxy menangani enkripsi TLS dan IAM authentication, bukan connection pooling.
- **IETF — RFC 9457: Problem Details for HTTP APIs:** https://www.rfc-editor.org/rfc/rfc9457 — standar format error API yang dipakai seragam di ketiga track.

---

← [P08 · Performa & footprint (benchmark sendiri)](../P08-performa-dan-footprint/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md)
