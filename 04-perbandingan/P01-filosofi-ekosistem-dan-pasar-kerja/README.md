# P01 · Filosofi, ekosistem & pasar kerja Indonesia

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan Bagian II di minimal dua track.

Memilih atau mempelajari tiga backend framework sekaligus sering membuat engineer terjebak membandingkan sintaks di permukaan. Padahal, perbedaan terbesar antara ASP.NET Core, Spring Boot, dan NestJS berakar pada filosofi desain, sejarah ekosistem, dan struktur pasar kerja yang membentuknya—termasuk di Indonesia. Modul ini memetakan akar filosofi tersebut dan menghubungkannya dengan domain nyata pada ketiga capstone di handbook ini.

---

## 1. Filosofi desain dan sejarah singkat

Ketiga stack lahir dari masalah dan era yang berbeda, sehingga cara mereka memandang "backend yang baik" juga berbeda:

1. **ASP.NET Core 10 (C# 14) — Batteries-included yang terpadu dan berorientasi performa:**
   Dikembangkan dan dikurasi langsung oleh Microsoft sebagai platform lintas OS (Windows, Linux, macOS) sejak era .NET Core. Hampir semua komponen inti—web server Kestrel, dependency injection, konfigurasi, logging, authentication, EF Core, hingga OpenTelemetry—dirancang agar saling menyatu tanpa perlu merangkai puluhan library pihak ketiga. Fokus utamanya adalah ergonomi developer, keamanan tipe statis, serta performa mentah hingga Native AOT.

2. **Spring Boot 4.2 (Java 25) — Convention-over-configuration di atas ekosistem enterprise:**
   Lahir untuk memangkas kompleksitas konfigurasi XML Spring Framework klasik. Filosofinya adalah opinionated defaults yang tetap bisa di-override di hampir setiap titik lewat starter dan auto-configuration. Keunggulan utamanya bukan hanya Spring Boot itu sendiri, melainkan kedewasaan ekosistem JVM selama hampir tiga dekade: driver database, integrasi perbankan, batch processing, messaging, hingga observabilitas sudah teruji di sistem mission-critical berskala besar.

3. **NestJS 12 (TypeScript 7) — Arsitektur modular untuk ekosistem Node.js:**
   Node.js awalnya unggul di kecepatan prototipe lewat Express, tetapi sering menjadi sulit dirawat saat tim dan codebase membesar karena terlalu bebas. NestJS hadir membawa struktur arsitektur modular yang terinspirasi dari Angular (Module, Controller, Service, Guard, Interceptor, Pipe) ke atas Node.js (dengan adapter Fastify atau Express). Kekuatan utamanya adalah menyatukan bahasa pemrograman antara tim frontend dan backend dalam satu bahasa TypeScript.

```mermaid
flowchart LR
    subgraph A["ASP.NET Core 10"]
        A1["Vendor tunggal terpadu: Microsoft"] --> A2["Kestrel + DI + EF Core + Aspire"]
        A2 --> A3["Kuat di ERP, B2B, sistem Microsoft, performa tinggi"]
    end

    subgraph S["Spring Boot 4.2"]
        S1["Ekosistem JVM luas & standar enterprise"] --> S2["Starter + Auto-Config + Virtual Threads"]
        S2 --> S3["Kuat di perbankan, fintech terregulasi, BUMN, skala besar"]
    end

    subgraph N["NestJS 12"]
        N1["Satu bahasa full-stack TypeScript"] --> N2["Module + Decorator + Prisma + Fastify"]
        N2 --> N3["Kuat di startup SaaS, produk cepat iterasi, BFF"]
    end
```

---

## 2. Perbandingan ekosistem dan siklus hidup teknologi

| Dimensi | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Bahasa & Runtime** | C# 14 di atas .NET 10 CLR | Java 25 di atas JVM | TypeScript 7 di atas Node.js 24 |
| **Package Manager** | NuGet (`dotnet add package`) | Maven (`pom.xml`) / Gradle | pnpm / npm (`package.json`) |
| **Web Server Bawaan** | Kestrel (sangat cepat, HTTP/1.1–3) | Embedded Tomcat / Undertow | Fastify atau Express adapter |
| **Tooling & IDE Utama** | Visual Studio, Rider, VS Code + C# Dev Kit | IntelliJ IDEA, VS Code Java Pack | VS Code, WebStorm, Cursor |
| **Kebijakan Rilis & LTS** | .NET LTS tiap 2 tahun (support 3 tahun) | Java LTS tiap 2 tahun; Spring Boot aktif berjenjang | Node.js Even LTS (30 bulan); NestJS rilis mayor rutin |
| **Opsi Kompilasi Ringan** | Native AOT bawaan SDK | GraalVM Native Image & Project Leyden / CDS | Single executable / bundling (esbuild/swc) |
| **Standar Orkestrasi Lokal** | .NET Aspire + `docker-compose` | Spring Boot Docker Compose + Testcontainers | `docker-compose` + Turborepo/Nx monorepo |

---

## 3. Peta pasar kerja dan domain industri di Indonesia

Di Indonesia, pemilihan stack di perusahaan jarang bersifat acak—ia mengikuti sejarah industri, integrasi mitra, dan ketersediaan talenta:

- **ASP.NET Core (C#) — Manufaktur, ERP, logistik, dan korporasi B2B:**
  Banyak perusahaan manufaktur, distributor, konglomerasi ritel, dan rumah sakit di Indonesia berjalan di atas ekosistem Windows Server, Active Directory / Microsoft Entra ID, SQL Server, dan integrasi SAP atau sistem ERP lokal. Proyek seperti [Capstone Mini ERP Manufaktur](../../01-aspnet-core/capstone-erp-manufaktur/README.md) (faktur pajak CoreTax, surat jalan, inventory multi-gudang) mencerminkan kebutuhan pasar .NET di Indonesia: stabil, terstruktur, dan dekat dengan sistem bisnis korporat.

- **Spring Boot (Java) — Perbankan, fintech pembayaran, BUMN, dan e-commerce besar:**
  Bank buku III/IV, bank digital, payment gateway berlisensi Bank Indonesia, hingga BUMN besar hampir selalu menjadikan Java dan Spring Boot sebagai tulang punggung core system atau middleware integrasi BI-FAST, QRIS, dan SNAP BI. Alasan utamanya adalah auditability, dukungan transaksi ACID yang matang, Virtual Threads Java 25 untuk konkurensi tinggi, dan ketersediaan engineer senior JVM di pasar lokal. Pola ini tercermin di [Capstone Mini Core Banking](../../02-spring-boot/capstone-core-banking/README.md).

- **NestJS (TypeScript) — Startup SaaS, software house, dan tim produk agile:**
  Startup B2B SaaS, aplikasi klinik/UMKM, dan tim produk yang frontend-nya memakai React, Next.js, atau Angular sangat menyukai NestJS karena tim bisa berbagi kontrak DTO/validasi dan mindset TypeScript tanpa berpindah bahasa. Iterasi fitur awal sangat cepat dan biaya onboarding developer JavaScript/TypeScript tergolong rendah. Pola ini dipraktikkan langsung di [Capstone AntreRapi SaaS Booking](../../03-nestjs/capstone-saas-booking/README.md).

> [!IMPORTANT]
> **Di production:** Ekosistem dan ketersediaan engineer senior di tim Anda jauh lebih menentukan keandalan sistem daripada selisih benchmark sintetis. Satu tim yang menguasai pola transaksi, observability, dan testing di satu stack hampir selalu mengalahkan tim yang memaksakan stack baru tanpa pengalaman operasional di production.

> [!WARNING]
> **Jebakan:** Mengikuti tren lowongan atau hype media sosial tanpa membaca konteks industri. Di Indonesia, jumlah lowongan startup TypeScript terlihat ramai di platform publik, tetapi banyak posisi backend mapan bergaji kompetitif di perbankan (Java/Spring) dan manufaktur/enterprise (.NET/C#) justru direkrut lewat jaringan alumni, headhunter, atau vendor ERP internal.

---

## 4. Memetakan pengetahuan lintas track

Jika Anda sudah menyelesaikan Bagian I dan II di satu track, Anda sebenarnya sudah menguasai ~70% konsep backend secara universal—yang berbeda hanyalah istilah, konvensi, dan alat bakunya. Gunakan [glosarium lintas framework](../../05-lampiran/glosarium.md) sebagai kamus istilah bersama saat membaca modul perbandingan berikutnya dari `P02` hingga `P09`.

---

## Latihan analisis

1. Buka masing-masing satu lowongan kerja backend engineer di Indonesia untuk kategori: (a) perusahaan manufaktur/distribusi, (b) bank digital atau payment gateway, dan (c) startup SaaS. Catat stack utama, database, message broker, dan syarat keamanan yang diminta.
2. Bandingkan temuan tersebut dengan daftar teknologi yang sudah Anda bangun pada ketiga capstone di repository ini. Identifikasi satu celah keterampilan spesifik yang paling relevan dengan target karier Anda dalam 6 bulan ke depan.

---

## Ringkasan

- ASP.NET Core unggul dalam keterpaduan platform dari Microsoft dan efisiensi runtime tinggi hingga Native AOT.
- Spring Boot unggul dalam kedewasaan ekosistem JVM untuk sistem finansial, integrasi enterprise, dan beban kerja berskala besar.
- NestJS unggul dalam menyatukan tim full-stack TypeScript dengan arsitektur modular yang rapi untuk iterasi produk cepat.
- Di Indonesia, ketiganya memiliki ceruk pasar kuat masing-masing: ERP/korporasi (.NET), perbankan/BUMN (Spring Boot), dan startup SaaS/produk digital (NestJS).

---

[Perbandingan](../README.md) · [Silabus](../../SILABUS.md) · [P02 · Rosetta Stone: satu konsep, tiga implementasi](../P02-rosetta-stone/README.md) →
