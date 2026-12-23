# Backend Engineering Handbook: ASP.NET Core, Spring Boot & NestJS

Materi belajar mandiri backend engineering dengan tiga framework, ditulis dalam bahasa Indonesia. Anda mulai dari nol (setiap track mengajarkan bahasanya dari awal) lalu naik bertahap sampai level production-ready: konvensi yang dipakai tim profesional, best practice production, dan arsitektur.

Setiap track punya profil industri dan capstone sendiri, sehingga contoh-contohnya dekat dengan pekerjaan nyata di Indonesia:

| Track | Bahasa | Profil industri | Capstone |
|---|---|---|---|
| [01 · ASP.NET Core](01-aspnet-core/README.md) | C# | Korporasi Microsoft-centric, asuransi, multifinance, manufaktur, kesehatan | [Mini ERP Manufaktur](01-aspnet-core/capstone-erp-manufaktur/README.md) |
| [02 · Spring Boot](02-spring-boot/README.md) | Java | Perbankan, telco, BUMN, e-commerce skala besar | [Mini Core Banking](02-spring-boot/capstone-core-banking/README.md) |
| [03 · NestJS](03-nestjs/README.md) | TypeScript | Startup, SaaS, agensi digital, software house | [SaaS Booking Multi-tenant](03-nestjs/capstone-saas-booking/README.md) |

Pembagian industri di atas adalah kecenderungan pasar, bukan aturan. Penjelasan lengkapnya ada di [RENCANA-KURIKULUM.md](RENCANA-KURIKULUM.md) bagian 2.

> **Handbook pendamping (Frontend):** untuk mempelajari sisi client dan full-stack frontend (React 19 dengan Vite, Next.js 16 App Router, dan Angular 22), termasuk pasangan UI **AntreRapi Console** (untuk NestJS `SaaS Booking Multi-tenant`) dan **FinCore Portal** (untuk Spring Boot `Mini Core Banking`), lihat [frontend-engineering-handbook](https://github.com/mumaralfajar/frontend-engineering-handbook).

---

## Struktur repository

```text
.
├── README.md                 # halaman ini
├── RENCANA-KURIKULUM.md      # rencana kurikulum yang disetujui: keputusan, stack, kurikulum, fase
├── PANDUAN-PENULISAN.md      # aturan bahasa, istilah, kode, callout untuk penulis
├── SILABUS.md                # daftar lengkap modul, estimasi jam, progres (dibuat otomatis)
├── SETUP.md                  # menyiapkan lingkungan kerja di Windows
├── 00-fondasi/               # 10 modul konsep lintas bahasa (F01–F10)
├── 01-aspnet-core/           # track C#: bagian 1–7 + capstone-erp-manufaktur/
├── 02-spring-boot/           # track Java: bagian 1–7 + capstone-core-banking/
├── 03-nestjs/                # track TypeScript: bagian 1–7 + capstone-saas-booking/
├── 04-perbandingan/          # 9 modul perbandingan ketiga framework (P01–P09)
├── 05-lampiran/              # glosarium, cheat sheet CLI, soal interview, referensi, troubleshooting
├── infra/                    # docker-compose bersama: database, broker, Keycloak, observability
├── scripts/                  # generator kerangka, data silabus, cek lingkungan
└── _template/                # template README modul dan README folder kode
```

| Folder / dokumen | Isi |
|---|---|
| [00-fondasi](00-fondasi/README.md) | Cara kerja komputer, terminal, Git, internet dan HTTP, desain REST API, SQL, NoSQL dan caching, Docker, keamanan web, peta arsitektur backend. Dipelajari sekali untuk semua track. |
| [01-aspnet-core](01-aspnet-core/README.md), [02-spring-boot](02-spring-boot/README.md), [03-nestjs](03-nestjs/README.md) | Tiga track dengan urutan modul yang sejajar: modul dengan nomor yang sama membahas topik yang sama di ketiga track. |
| [04-perbandingan](04-perbandingan/README.md) | Filosofi dan ekosistem, "Rosetta Stone" konsep antar-framework, DI, request pipeline, data access, model concurrency, performa, dan kapan memilih yang mana. |
| [05-lampiran](05-lampiran/README.md) | [Glosarium](05-lampiran/glosarium.md), [cheat sheet CLI](05-lampiran/cheat-sheet-cli.md), [troubleshooting Windows](05-lampiran/troubleshooting-windows.md), soal interview per track, dan [daftar referensi](05-lampiran/referensi.md). |
| [infra](infra/README.md) | Satu `docker-compose` dengan profile: PostgreSQL (+pgvector), SQL Server, MongoDB, Redis, RabbitMQ, Kafka (+Kafka UI), NATS, Keycloak, SeaweedFS (S3), Azurite, Mailpit, observability (grafana/otel-lgtm), dan Aspire Dashboard. |
| [scripts](scripts/) | `generate-kerangka.mjs` (generator), `silabus-data.mjs` (sumber data silabus), dan `cek-lingkungan.ps1` (cek tools di mesin). |
| [_template](_template/) | [README-modul.md](_template/README-modul.md) dan [README-kode.md](_template/README-kode.md). |

Setiap track terbagi menjadi tujuh bagian ditambah capstone:

| Bagian | Modul | Topik |
|---|---|---|
| I · Bahasa dari nol | 01–16 | Sintaks, OOP, error handling, generics, async, build tool, unit test, design pattern |
| II · Fondasi framework | 17–25 | Anatomi project, DI, configuration, REST API, validation, request pipeline, data access |
| III · Production-ready | 26–34 | Authentication, authorization, security hardening, testing lanjutan, caching, background job, messaging, resilience, file dan notifikasi |
| IV · Arsitektur | 35–41 | Clean/Hexagonal/Vertical Slice, DDD, modular monolith, CQRS, microservices, GraphQL dan real-time, performa |
| V · DevOps & operasi | 42–46 | Container, CI/CD, observability, Kubernetes, cloud deployment |
| VI · Integrasi | 47–49 | Layanan Indonesia, modernisasi legacy, AI/LLM |
| VII · Topik khusus track | 50–53 | Topik yang khas untuk ekosistem masing-masing |

---

## Cara memakai materi

### Urutan yang disarankan

Mulailah dari **00-fondasi**. Modul fondasi menjelaskan konsep yang dipakai di semua track (HTTP, SQL, Docker, keamanan), sehingga track tidak perlu mengulanginya. Kalau Anda sudah menguasai sebagian topik, baca bagian Tujuan pembelajaran dan kerjakan latihannya; bila lancar, lanjut ke modul berikutnya.

Setelah fondasi, pilih salah satu dari dua jalur:

1. **Satu track sampai tuntas.** Cocok bila Anda menargetkan satu ekosistem, misalnya untuk melamar kerja di industri tertentu. Kerjakan Bagian I sampai VII beserta capstone M1–M5, lalu baca modul perbandingan sebagai penutup.
2. **Tiga track paralel per bagian.** Cocok bila Anda ingin refresh ketiganya sekaligus. Selesaikan satu bagian di ketiga track (misalnya Bagian II di ASP.NET Core, Spring Boot, lalu NestJS) sebelum pindah ke bagian berikutnya. Karena nomor modul sejajar, Anda bisa membandingkan solusi ketiga framework untuk masalah yang sama.

```mermaid
flowchart LR
    F[00 · Fondasi] --> P{Pilih jalur}
    P -->|satu track| T1[Bagian I–VII + capstone · satu track]
    P -->|paralel| T3[Bagian N di tiga track · lalu Bagian N+1]
    T1 --> C[04 · Perbandingan]
    T3 --> C
```

Estimasi waktu belajar per modul dan per bagian ada di [SILABUS.md](SILABUS.md). Sebagai gambaran, satu track lengkap (termasuk fondasi dan capstone) diperkirakan sekitar 435 jam.

### Cara membaca satu modul

Setiap modul memakai struktur yang sama (lihat [template modul](_template/README-modul.md)):

| Bagian | Fungsinya |
|---|---|
| Tujuan pembelajaran | Apa yang bisa Anda lakukan setelah modul selesai. Pakai sebagai daftar periksa. |
| Konsep | Masalah yang diselesaikan, lalu penjelasan dan diagram. |
| Praktik | Langkah demi langkah. Kode lengkapnya ada di folder `kode/` modul tersebut. |
| Konvensi & best practice production | Cara yang dipakai tim profesional dan alasannya. |
| Kesalahan umum (anti-pattern) | Kode yang salah, akibatnya, dan perbaikannya. |
| Di dunia nyata | Konteks industri track tersebut. |
| Latihan | 3–6 latihan berjenjang (Dasar, Menengah, Tantangan) dengan kriteria selesai. |
| Ringkasan dan Referensi resmi | Poin kunci dan tautan ke dokumentasi resmi. |
| Checkpoint capstone | Mulai Bagian II: apa yang ditambahkan ke capstone setelah modul ini. |

Sebaiknya Anda mengetik ulang kode di bagian Praktik alih-alih menyalinnya. Bandingkan dengan isi folder `kode/` hanya bila hasil Anda berbeda. Petunjuk run dan test ada di `kode/README.md`.

### Mengerjakan latihan dan memakai solusi

- Kerjakan latihan di folder Anda sendiri, di luar `kode/` dan `solusi/`, agar contoh aslinya tetap utuh.
- Setiap latihan punya kriteria selesai yang bisa Anda cek sendiri, misalnya test tertentu lulus atau endpoint mengembalikan status code tertentu.
- Solusi ada di `solusi/latihan-N/` sebagai project yang lulus test. README-nya menjelaskan *kenapa* solusinya begitu. Buka solusi setelah Anda mencoba sungguh-sungguh, atau untuk membandingkan pendekatan setelah selesai.
- Solusi bukan satu-satunya jawaban benar. Kalau pendekatan Anda berbeda tetapi memenuhi kriteria selesai, bandingkan trade-off-nya.

### Capstone dibangun bertahap

Capstone tidak dikerjakan di akhir, tetapi tumbuh bersama materi lewat lima milestone:

| Milestone | Setelah | Isi |
|---|---|---|
| M1 | Bagian II | Domain inti, persistence, transaksi |
| M2 | Bagian III | Security, testing, caching, background job, messaging, integrasi pihak ketiga |
| M3 | Bagian IV | Refactor ke modular monolith + DDD, ekstrak satu service, GraphQL/real-time |
| M4 | Bagian V | Container, CI/CD, observability, deploy ke Kubernetes/cloud |
| M5 | Bagian VI–VII | Integrasi lokal, legacy, fitur AI, hardening akhir |

Bagian Checkpoint capstone di setiap modul memberi tahu apa yang perlu Anda tambahkan.

---

## Versi baseline

Runtime memakai versi **LTS**, sesuai praktik production. Fitur dari versi yang lebih baru dibahas dalam callout *Yang baru di versi berikutnya*. Versi persis dicek ulang di awal setiap fase penulisan (baseline dicek 8 Desember 2026).

| | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|
| Runtime | **.NET 10 LTS** (.NET 11 STS rilis Nov 2026 → sisipan) | **Java 25 LTS** (Java 27 non-LTS → sisipan) | **Node.js 26 LTS** |
| Bahasa | C# 14 | Java 25 | TypeScript (versi stabil terbaru) |
| Framework | ASP.NET Core 10 | Spring Boot 4.x (Spring Framework 7) | NestJS 12 (ESM, Standard Schema, Vitest) |
| Build / package | dotnet CLI, NuGet | Maven (Gradle sebagai pembanding) | pnpm |
| IDE | VS Code + C# Dev Kit / Rider / Visual Studio | IntelliJ IDEA / VS Code | VS Code / WebStorm |

Stack lengkap per track (database, broker, cloud, observability) ada di [RENCANA-KURIKULUM.md](RENCANA-KURIKULUM.md) bagian 4.

---

## Mulai cepat

1. **Siapkan tools.** Ikuti [SETUP.md](SETUP.md) untuk memasang SDK, IDE, Git, dan Docker Desktop di Windows. Anda cukup memasang tools untuk track yang akan dipelajari.
2. **Cek lingkungan.** Jalankan skrip cek dari root repository. Skrip ini berjalan di PowerShell 7 (`pwsh`) maupun Windows PowerShell 5.1 (`powershell`, bawaan Windows):

   ```powershell
   # PowerShell 7 (bila sudah terpasang)
   pwsh -NoProfile -File .\scripts\cek-lingkungan.ps1

   # Windows PowerShell 5.1 (bawaan Windows 10/11)
   powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\cek-lingkungan.ps1
   ```

   Skrip [cek-lingkungan.ps1](scripts/cek-lingkungan.ps1) memeriksa tools yang dibutuhkan materi ini beserta versinya. Kalau repository diunduh sebagai ZIP dan `pwsh` menolak menjalankan skrip, jalankan `Unblock-File .\scripts\cek-lingkungan.ps1` lebih dulu. Detail pemakaiannya ada di [SETUP.md](SETUP.md).
3. **Kenali infrastruktur bersama.** Baca [infra/README.md](infra/README.md) untuk mengetahui service apa saja yang tersedia dan profile mana yang perlu dijalankan. Setiap modul menyebutkan service yang dibutuhkannya di bagian Prasyarat.
4. **Mulai belajar.** Buka [F01 · Cara kerja komputer & program](00-fondasi/F01-cara-kerja-komputer-dan-program/README.md), atau langsung ke track pilihan Anda lewat [SILABUS.md](SILABUS.md).

> [!TIP]
> Kalau Anda menemui kendala khas Windows (PATH, line ending, port bentrok, WSL2), lihat [SETUP.md bagian 10](SETUP.md#10-troubleshooting), [infra/README.md](infra/README.md#troubleshooting), dan [troubleshooting Windows](05-lampiran/troubleshooting-windows.md).

---

## Status pengerjaan

Materi ini ditulis bertahap. Progres per modul (Belum ditulis, Draft, Selesai) dihitung otomatis dan ditampilkan di bagian Progres [SILABUS.md](SILABUS.md). Total ada 188 unit: 10 fondasi, 3 × 54 unit track (53 modul + capstone), 9 perbandingan, dan 7 lampiran.

| Fase | Isi | Jumlah | Status |
|---|---|---|---|
| 0 | Kerangka repo, README, SILABUS, template modul, glosarium awal, `infra/docker-compose`, cek tools di mesin | — | Selesai |
| 1 | 00-fondasi | 10 modul | Selesai |
| 2 | Bagian I (bahasa) × 3 track | 48 modul | Selesai (48/48) |
| 3 | Bagian II × 3 + capstone M1 | 27 modul | Selesai (27/27 modul Bagian II + Capstone M1 × 3) |
| 4 | Bagian III × 3 + capstone M2 | 27 modul | Selesai (27/27 modul Bagian III + Capstone M2 × 3) |
| 5 | Bagian IV × 3 + capstone M3 | 21 modul | Selesai (21/21 modul + 3 Capstone M3) |
| 6 | Bagian V × 3 + capstone M4 | 15 modul | Selesai (15/15 modul + 3 Capstone M4) |
| 7 | Bagian VI–VII × 3 + capstone M5 (final) | 21 modul | Selesai (21/21 modul + 3 Capstone M5) |
| 8 | 04-perbandingan, 05-lampiran, review konsistensi menyeluruh | 9 modul + lampiran | Selesai (9/9 modul perbandingan + 7/7 lampiran + audit menyeluruh) |

Setiap fase diakhiri dengan review sebelum lanjut ke fase berikutnya. Fase 0 dan Fase 1 telah lulus review: generator kerangka (`node scripts/generate-kerangka.mjs --check`), seluruh pengujian `00-fondasi` (`F01`–`F10`), serta smoke test profil Docker `infra/` (`nest`, `spring`, `aspnet`) lulus. Konfigurasi `JAVA_HOME` scope User telah diarahkan ke JDK 25 sesuai [SETUP.md bagian 5.4–5.6](SETUP.md#54-set-java_home-dan-path-scope-user) (pembersihan entri Java lama di Machine PATH bersifat opsional dengan hak Administrator bila belum dijalankan di mesin lokal).

---

## Untuk penulis

Sebelum menulis atau mengubah materi, baca dokumen berikut:

- [PANDUAN-PENULISAN.md](PANDUAN-PENULISAN.md): aturan bahasa dan istilah, struktur modul, callout, konvensi kode, latihan, dan daftar periksa sebelum modul dianggap selesai. Kalau ada aturan yang bertentangan dengan dokumen lain, panduan ini yang berlaku.
- [_template/README-modul.md](_template/README-modul.md): template README modul.
- [_template/README-kode.md](_template/README-kode.md): template README untuk folder `kode/` dan `solusi/latihan-N/`.

### Generator kerangka

Struktur modul, folder, dan estimasi jam didefinisikan di [scripts/silabus-data.mjs](scripts/silabus-data.mjs). Generator membuat kerangka modul, README per bagian, dan `SILABUS.md` dari data tersebut:

```powershell
# Tulis/perbarui kerangka, README bagian, dan SILABUS.md
node scripts/generate-kerangka.mjs

# Hanya laporkan file yang akan dibuat/diperbarui, tanpa menulis apa pun.
# Exit code 1 bila ada file usang (mis. SILABUS.md belum mencerminkan penanda status terbaru).
node scripts/generate-kerangka.mjs --check
```

Jangan mengedit `SILABUS.md` atau README per bagian secara manual. Ubah `silabus-data.mjs`, lalu jalankan generator.

### Maintenance & cek versi lokal

Workflow CI memakai *path-filtering* berbasis `git diff`: perubahan dokumentasi (`*.md`) saja hanya menjalankan `verify-kerangka-markdown`, sedangkan job track/lab/solusi hanya berjalan bila area terkait berubah (atau lewat `workflow_dispatch`). Untuk memantau pembaruan versi dependency baseline tanpa biaya CI (membaca versi pinned 3 capstone dari NuGet, Maven Central, dan npm):

```powershell
node scripts/check-outdated-versions.mjs
node scripts/check-outdated-versions.mjs --track=nestjs
node scripts/check-outdated-versions.mjs --json
```

### Penanda status

Generator membaca penanda berupa komentar HTML di dalam file Markdown:

| Penanda | Arti |
|---|---|
| `<!-- kerangka:stub -->` | Baris pertama file kerangka yang belum ditulis. Modul dihitung **Belum ditulis**, dan generator boleh menimpa file ini. |
| `<!-- status:draft -->` | Modul sedang ditulis atau menunggu review. Modul dihitung **Draft**. |
| `<!-- kerangka:generated -->` | File yang selalu dibuat ulang oleh generator (`SILABUS.md`, README per bagian). |
| (tanpa penanda) | Modul dihitung **Selesai**. Generator tidak pernah menimpa file tanpa penanda. |

Alurnya: saat mulai menulis, hapus `<!-- kerangka:stub -->` dan tambahkan `<!-- status:draft -->`. Setelah materi, `kode/`, dan `solusi/` lulus build, test, dan review, hapus `<!-- status:draft -->`, lalu jalankan generator agar progres di `SILABUS.md` ikut diperbarui. Langkah lengkapnya ada di [PANDUAN-PENULISAN.md](PANDUAN-PENULISAN.md) bagian 9.

---

## Catatan

- **Data contoh fiktif.** Semua nama orang, perusahaan, NIK, NPWP, nomor rekening, dan transaksi di materi dan kode adalah fiktif. Kemiripan dengan data nyata tidak disengaja.
- **Merek dagang.** Nama produk, layanan, dan perusahaan yang disebut (Microsoft, .NET, Java, Spring, Node.js, NestJS, Docker, AWS, Azure, Google Cloud, Midtrans, Xendit, dan lainnya) adalah milik pemiliknya masing-masing. Penyebutannya hanya untuk keperluan edukasi dan tidak menyiratkan afiliasi atau dukungan.
- **Topik regulasi bersifat edukasi.** Materi yang menyinggung ketentuan Bank Indonesia (SNAP, QRIS, BI-FAST), OJK, DJP (Coretax/e-Faktur), UU Pelindungan Data Pribadi, dan Kemenkes (SATUSEHAT) disederhanakan untuk belajar dan memakai simulasi. Materi ini bukan nasihat hukum atau kepatuhan. Untuk implementasi sungguhan, selalu rujuk dokumen dan spesifikasi resmi terbaru dari instansi terkait.
