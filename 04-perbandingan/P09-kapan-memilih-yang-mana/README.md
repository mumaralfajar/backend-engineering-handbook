# P09 · Kapan memilih yang mana

> **Bagian:** 04 · Perbandingan · **Estimasi:** ±2 jam · **Prasyarat:** Minimal menyelesaikan P01–P08 atau minimal dua track hingga Bagian V.

Tidak ada satu backend framework terbaik untuk semua proyek. Keputusan arsitektur yang matang selalu menyeimbangkan kebutuhan domain bisnis, kendala operasional (biaya cloud, cold start, compliance), profil keahlian tim, serta kemudahan rekrutmen jangka panjang. Modul penutup bagian perbandingan ini menyatukan seluruh temuan `P01`–`P08` menjadi kerangka keputusan praktis.

---

## 1. Pohon keputusan pemilihan framework

```mermaid
flowchart TD
    S["Mulai: Tentukan Konteks Proyek Backend"] --> Q1{"Ada standar perusahaan / integrasi eksisting dominan?"}
    Q1 -- "Ekosistem Microsoft, SAP, Windows/AD, ERP" --> NET["Pilih ASP.NET Core 10"]
    Q1 -- "Perbankan, BUMN, Payment Switch, JVM eksisting" --> SB["Pilih Spring Boot 4.2"]
    Q1 -- "Tim Full-stack TypeScript / Frontend React-Next-Angular" --> NJ["Pilih NestJS 12"]
    Q1 -- "Greenfield bebas kendala legacy" --> Q2{"Prioritas utama?"}
    Q2 -- "Cold start serverless / RAM sangat ketat / I/O mentah" --> NET2["ASP.NET Core (Native AOT) atau NestJS Fastify"]
    Q2 -- "Sistem finansial kompleks, batch besar, regulasi audit ketat" --> SB2["Spring Boot 4.2 (Java 25 Virtual Threads)"]
    Q2 -- "Time-to-market SaaS cepat + kontrak tipe sama dengan frontend" --> NJ2["NestJS 12 + Prisma 7"]
```

---

## 2. Matriks skoring lintas dimensi

Skala indikatif (`★` sampai `★★★★★`) berdasarkan keseimbangan ergonomi, ekosistem, dan biaya operasional:

| Kriteria Keputusan | ASP.NET Core 10 | Spring Boot 4.2 | NestJS 12 |
|---|---|---|---|
| **Time-to-Market Tim Kecil (2–5 orang)** | ★★★★☆ | ★★★☆☆ | ★★★★★ (berbagi TS dengan frontend) |
| **Skala Enterprise Multi-Tim & Modularitas** | ★★★★★ | ★★★★★ | ★★★★☆ (butuh disiplin monorepo/lint) |
| **Ekosistem Perbankan, ISO 8583, Batch, & Kafka** | ★★★★☆ | ★★★★★ (standar de facto) | ★★★☆☆ |
| **Efisiensi Memori & Cold Start (Native/AOT)** | ★★★★★ (Native AOT paling matang) | ★★★★☆ (AppCDS / GraalVM butuh tuning) | ★★★★☆ (ringan tanpa AOT kompleks) |
| **Integrasi Ekosistem Microsoft / Entra ID / ERP** | ★★★★★ | ★★★☆☆ | ★★★☆☆ |
| **Performa Komputasi & Throughput I/O Mentah** | ★★★★★ | ★★★★★ (Virtual Threads) | ★★★★☆ (Fastify; lemah di CPU-bound) |
| **Ketersediaan Talenta Startup di Indonesia** | ★★★☆☆ | ★★★★☆ | ★★★★★ |
| **Ketersediaan Talenta Korporat/Perbankan ID** | ★★★★☆ (ERP/manufaktur) | ★★★★★ (bank/BUMN/fintech) | ★★★☆☆ |

---

## 3. Lima studi kasus Indonesia dan rekomendasinya

1. **Bank digital / Payment Gateway terhubung BI-FAST & SNAP BI:**
   - **Rekomendasi:** **Spring Boot 4.2 (Java 25)**.
   - **Alasan:** Ekosistem library kriptografi/HSM, Spring Batch untuk rekonsiliasi harian, Virtual Threads untuk I/O ke core switching, serta banyaknya engineer senior perbankan di Indonesia yang terbiasa mengaudit sistem JVM.
   - **Kompromi:** Footprint RAM per container lebih besar dan butuh konfigurasi warm-up / readiness probe yang cermat.

2. **Sistem ERP Manufaktur, Gudang, dan e-Faktur CoreTax:**
   - **Rekomendasi:** **ASP.NET Core 10 (C# 14)**.
   - **Alasan:** Kekuatan LINQ + EF Core untuk query relasional kompleks, integrasi mulus dengan Microsoft Entra ID / SQL Server / dokumen Office, dan stabilitas jangka panjang LTS Microsoft.
   - **Kompromi:** Tim frontend biasanya tetap terpisah memakai TypeScript/React atau Angular.

3. **SaaS Multi-tenant B2B untuk Klinik / UMKM / Booking Antrean:**
   - **Rekomendasi:** **NestJS 12 (TypeScript 7)**.
   - **Alasan:** Satu tim full-stack TypeScript bisa menggarap frontend Next.js/React dan backend NestJS sekaligus, berbagi skema validasi Zod, dan merilis fitur cepat.
   - **Kompromi:** Wajib disiplin menjaga Event Loop agar tidak terblokir tugas berat (pindahkan ekspor PDF/AI ke worker atau queue).

4. **API Aggregator Logistik & E-Commerce Bertraffic Tinggi (I/O murni, tim kecil):**
   - **Rekomendasi:** **ASP.NET Core Minimal API** atau **NestJS + Fastify**.
   - **Alasan:** Kedua opsi menawarkan startup cepat, RAM hemat, dan throughput tinggi tanpa kompleksitas tuning JVM.

5. **Platform Integrasi Kesehatan (SATUSEHAT FHIR / BPJS VClaim):**
   - **Rekomendasi:** **ASP.NET Core** (jika rumah sakit sudah berbasiskan .NET/Windows) atau **Spring Boot** (jika platform dikelola konsorsium fintech/healthtech berskala nasional). Keduanya punya dukungan library validasi skema, enkripsi, dan worker retry yang kokoh.

---

## 4. Strategi karier: Pola engineer "T-Shaped"

Mempelajari ketiga stack di handbook ini bukan berarti Anda harus melamar pekerjaan untuk ketiganya sekaligus. Strategi paling efektif di pasar kerja Indonesia adalah pola **T-shaped**:

- **Kedalaman vertikal (1 stack utama):** Kuasai satu stack hingga level production lengkap (Bagian I–VII + Capstone M1–M5), termasuk debugging memory/GC, observability, CI/CD, dan tuning database.
- **Keluasan horizontal (2 stack pendamping):** Gunakan `P01`–`P08` dan Bagian II–III pada dua stack lainnya agar Anda bisa membaca arsitektur tim lain, memimpin proyek lintas divisi, atau beradaptasi cepat jika perusahaan bermigrasi.

> [!IMPORTANT]
> **Di production:** Keputusan memilih framework yang tepat barulah 20% dari keberhasilan sistem. Sisanya—80%—ditentukan oleh desain skema database, kejelasan batas transaksi, observability, automasi test, dan disiplin operasional tim Anda.

> [!WARNING]
> **Jebakan:** Mengganti framework hanya karena tren baru (resume-driven development) atau karena satu benchmark mikro. Biaya rewrite sistem production yang sudah berjalan jauh lebih mahal daripada mengoptimalkan query SQL atau arsitektur caching pada stack yang sudah dikuasai tim.

---

## Latihan analisis

1. Pilih satu ide produk backend nyata (misalnya sistem payroll UMKM, platform lelang B2B, atau gateway IoT gudang dingin).
2. Tulis satu mini **Architecture Decision Record (ADR)** maksimal 1 halaman yang mencakup:
   - Konteks & batasan tim (jumlah engineer, target peluncuran, integrasi wajib).
   - Opsi yang dipertimbangkan (ASP.NET Core, Spring Boot, NestJS).
   - Keputusan final beserta alasan teknis dan non-teknis.
   - Konsekuensi & rencana mitigasi risiko utama dari stack terpilih.

---

## Ringkasan

- Tidak ada pemenang mutlak: ASP.NET Core unggul pada keterpaduan platform & efisiensi Native AOT, Spring Boot unggul pada ekosistem enterprise/finansial, dan NestJS unggul pada kecepatan kolaborasi full-stack TypeScript.
- Pilihan terbaik adalah yang paling selaras dengan domain bisnis, integrasi eksisting, profil tim, dan kebutuhan operasional jangka panjang.
- Langkah selanjutnya: lengkapi persiapan karier dan referensi harian Anda di [05-lampiran](../../05-lampiran/README.md).

---

← [P08 · Performa & footprint (benchmark sendiri)](../P08-performa-dan-footprint/README.md) · [Perbandingan](../README.md) · [Silabus](../../SILABUS.md)
