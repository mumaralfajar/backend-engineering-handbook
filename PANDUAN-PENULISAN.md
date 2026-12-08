# Panduan Penulisan Materi

Dokumen ini adalah aturan main untuk menulis setiap modul, contoh kode, dan dokumen di repository ini. Tujuannya agar ketiga track terasa ditulis oleh satu tangan, walaupun dikerjakan bertahap dan paralel.

Kalau ada aturan yang bertentangan dengan dokumen lain, panduan ini yang berlaku. Kalau ada situasi yang tidak tercakup, ikuti semangat bagian 1, lalu tambahkan aturannya ke sini.

---

## 1. Pembaca dan nada

**Pembaca** adalah orang yang belajar mandiri, diasumsikan pemula total di bahasa track yang sedang dibaca, tetapi ingin mencapai level yang siap production: paham konvensi, best practice, dan arsitektur. Setiap track harus bisa dimulai dari nol tanpa membaca track lain.

**Nada** seperti senior engineer yang membimbing junior di tim: langsung, jelas, jujur soal trade-off, dan tidak menggurui.

- Sapa pembaca dengan **"Anda"**. Pakai **"kita"** untuk langkah yang dikerjakan bersama ("kita buat project baru").
- Selalu jelaskan **kenapa** sebelum **bagaimana**. Pemula yang hanya tahu caranya akan bingung saat situasinya sedikit berbeda.
- Jangan berlebihan. Hindari "sangat mudah", "cukup sederhana", "tinggal", dan sejenisnya. Yang mudah bagi penulis belum tentu mudah bagi pembaca.
- Jujur soal kekurangan: kalau sebuah pendekatan punya kelemahan, sebutkan.
- Satu paragraf membawa satu gagasan. Kalimat pendek lebih baik daripada kalimat panjang berlapis.

---

## 2. Bahasa dan istilah

Penjelasan ditulis dalam bahasa Indonesia yang baku tetapi luwes. Istilah teknis yang lazim diucapkan developer Indonesia dalam bahasa Inggris **tetap dalam bahasa Inggris**.

**Patokannya:** kalau developer Indonesia di daily standup mengucapkannya dalam bahasa Inggris, tulis dalam bahasa Inggris.

### 2.1 Tetap bahasa Inggris (contoh, bukan daftar lengkap)

framework, library, runtime, compiler, build, deploy, debug, bug, request, response, endpoint, route, middleware, controller, service, repository, entity, query, index, cache, thread, callback, interface, class, object, method, function, property, field, constructor, exception, logging, container, image, pipeline, commit, branch, merge, pull request, deployment, rollback, load balancer, rate limiting, token, payload, header, schema, migration, dependency, package, test, unit test, mock, stub, refactor, design pattern, event, message broker, queue, topic, consumer, producer, worker, job, scheduler, cluster, node, pod, upload, download, server, client, database.

### 2.2 Pakai bahasa Indonesia

Kata yang padanannya sudah alami dan umum dipakai: aplikasi, pengguna (tetapi `User` di kode dan "role user" di konteks otorisasi), keamanan, transaksi, rekening, nasabah, data, berkas/file (keduanya boleh), pengaturan (untuk setting UI; untuk konsep teknis pakai konfigurasi, mis. "file konfigurasi", "mengonfigurasi"; nama kelas/kunci tetap apa adanya seperti `IConfiguration`), kinerja/performa (keduanya boleh), dan istilah domain bisnis Indonesia (angsuran, faktur pajak, stok opname, tutup buku).

### 2.3 Hindari terjemahan paksa

| Jangan tulis | Tulis |
|---|---|
| antarmuka | interface |
| pustaka | library |
| kerangka kerja | framework |
| peladen | server |
| kueri | query |
| pengecualian | exception |
| utas | thread |
| tembolok | cache |
| basis data | database |
| perangkat tengah | middleware |
| injeksi ketergantungan | dependency injection |

Istilah Indonesia yang sudah baku di dunia pendidikan, seperti "pemrograman berorientasi objek", boleh dipakai dengan singkatan Inggrisnya: "pemrograman berorientasi objek (OOP)". Setelah itu cukup tulis OOP.

### 2.4 Tata tulis istilah Inggris

- **Imbuhan Indonesia + kata Inggris dipisah tanda hubung:** di-deploy, men-deploy, di-build, di-cache, ter-cache, di-commit, meng-commit, di-inject, di-mock, di-refactor.
- **Tidak ada jamak Inggris** di dalam kalimat Indonesia: "beberapa endpoint", bukan "beberapa endpoints". Jamak dibentuk dengan kata bantu (beberapa, semua, para, banyak). Hindari pengulangan istilah Inggris seperti "endpoint-endpoint".
- **Istilah asing tidak dicetak miring.** Di dokumen teknis, huruf miring di setiap istilah justru mengganggu.
- **Kode, identifier, nama file, perintah, dan nilai konfigurasi** ditulis dengan `backtick`: `DbContext`, `@Transactional`, `appsettings.json`, `dotnet build`.
- **Nama produk tidak memakai backtick:** ASP.NET Core, Spring Boot, NestJS, PostgreSQL, Redis, Kafka, Docker.
- Penulisan nama produk mengikuti penulisan resminya: ASP.NET Core, .NET, Node.js, NestJS, TypeScript, JavaScript, PostgreSQL, SQL Server, MongoDB, RabbitMQ, Apache Kafka, Kubernetes, GitHub Actions, OpenTelemetry.

### 2.5 Istilah baru

Saat istilah penting pertama kali muncul di sebuah modul, beri definisi singkat dalam bahasa Indonesia, lalu pastikan istilah itu ada di [glosarium](05-lampiran/glosarium.md).

> Contoh: **Dependency injection** (DI) adalah teknik yang membuat sebuah object *menerima* dependency-nya dari luar, alih-alih membuatnya sendiri.

---

## 3. Struktur dan panjang modul

Setiap modul memakai [template modul](_template/README-modul.md) dan urutan bagiannya tidak diubah. Bagian yang memang tidak relevan boleh dihilangkan, tetapi jangan ditambah bagian baru di level `##`.

| Jenis modul | Target panjang materi (di luar kode) |
|---|---|
| Fondasi bersama | 2.500–4.500 kata |
| Bagian I (bahasa) | 3.000–5.000 kata |
| Bagian II–VII | 3.500–6.000 kata |
| Modul berat (DDD, microservices, Kubernetes, dll.) | sampai 7.000 kata |

Angka ini merinci target 3.000–6.000 kata di RENCANA-KURIKULUM.md bagian 11 dan menggantikannya.

Panjang bukan tujuan. Kalau topik selesai dijelaskan dengan baik dalam kata yang lebih sedikit, berhenti.

**Level** di baris metadata modul mengikuti bagiannya, sama di ketiga track: Fondasi dan Bagian I = Pemula; Bagian II–III = Menengah; Bagian IV–VII dan Perbandingan = Lanjut.

### 3.1 Aturan isi

1. **Mulai dari masalah.** Buka bagian Konsep dengan masalah nyata yang diselesaikan topik ini.
2. **Satu konsep, satu contoh.** Setiap konsep baru langsung diikuti contoh kode kecil.
3. **Bertahap.** Mulai dari versi paling sederhana yang benar, lalu tingkatkan ke versi production. Jangan langsung menampilkan versi akhir yang rumit.
4. **Konteks industri.** Mulai Bagian II, contoh memakai domain capstone track. Di Bagian I, contohnya kecil tetapi dekat dengan domain track:
   - C#: stok gudang, item, pesanan pembelian.
   - Java: rekening, saldo, bunga tabungan, mutasi.
   - TypeScript: jadwal, slot booking, pelanggan, tenant.
5. **Kesalahan umum harus nyata.** Tunjukkan kode yang salah, jelaskan akibatnya, lalu tunjukkan perbaikannya.
6. **Versi disebutkan.** Fitur yang berstatus preview atau eksperimental diberi tanda jelas. Fitur dari versi yang lebih baru dari baseline dimasukkan ke callout `> [!NOTE]` berlabel **Yang baru di versi berikutnya:** (lihat bagian 4).
7. **Klaim faktual harus diverifikasi** ke dokumentasi resmi: versi, perilaku default, nama API, status lisensi, dan regulasi. Sumbernya dicantumkan di bagian Referensi resmi.
8. **Jangan menyalin dokumentasi resmi.** Parafrasekan dengan kata-kata sendiri dan beri tautan.

### 3.2 Baseline versi

| | ASP.NET Core | Spring Boot | NestJS |
|---|---|---|---|
| Runtime | .NET 10 LTS | Java 25 LTS | Node.js 26 LTS |
| Framework | ASP.NET Core 10 | Spring Boot 4.x (versi GA terbaru saat menulis) | NestJS 12 |
| Bahasa | C# 14 | Java 25 | TypeScript (versi stabil terbaru) |

Sebelum menulis sebuah fase, cek ulang versi patch terbaru dan perubahan penting sejak baseline ini.

---

## 4. Callout

Pakai sintaks alert GitHub. Sintaks ini dirender di GitHub; preview Markdown bawaan VS Code mungkin menampilkannya sebagai blockquote biasa kecuali dipasang extension yang mendukung alert. Jangan membuat gaya callout sendiri.

| Sintaks | Dipakai untuk | Label pembuka |
|---|---|---|
| `> [!NOTE]` | Informasi tambahan yang berguna tetapi tidak wajib | (tanpa label) |
| `> [!TIP]` | Cara kerja yang lebih efektif, shortcut | (tanpa label) |
| `> [!IMPORTANT]` | Praktik production | **Di production:** |
| `> [!WARNING]` | Jebakan yang sering terjadi | **Jebakan:** |
| `> [!CAUTION]` | Risiko keamanan atau kehilangan data | **Keamanan:** |
| `> [!NOTE]` | Fitur dari versi setelah baseline | **Yang baru di versi berikutnya:** |

Contoh:

```markdown
> [!IMPORTANT]
> **Di production:** jangan pernah menyimpan connection string di `appsettings.json` yang di-commit. Pakai User Secrets saat development dan Azure Key Vault di production.
```

Satu callout membahas satu hal. Jangan memakai lebih dari dua callout berturut-turut.

---

## 5. Kode

### 5.1 Prinsip

- **Setiap potongan kode di materi berasal dari project nyata** di folder `kode/` atau `solusi/` modul tersebut, dan project itu harus lulus build dan test. Pseudo-code hanya boleh dipakai bila diberi label jelas: `// Pseudo-code, tidak untuk dijalankan`.
- **Code block yang menampilkan isi berkas diawali path file** sebagai komentar di baris pertama, dengan sintaks komentar bahasa tersebut. Untuk format tanpa komentar (JSON murni seperti `package.json`), tulis path-nya di kalimat tepat sebelum code block. Blok perintah terminal dan keluaran tidak memakai path.

  ```csharp
  // File: src/MiniErp.Inventory/Domain/Item.cs
  ```

- Setiap code block wajib memakai penanda bahasa yang sesuai isinya, misalnya: `csharp`, `java`, `kotlin`, `typescript`, `javascript`, `json`, `yaml`, `sql`, `bash`, `powershell`, `xml`, `dockerfile`, `http`, `prisma`, `protobuf`, `graphql`, `properties`, `dotenv`, `mermaid`, `text`. Pohon folder dan keluaran terminal memakai `text`.
- Potongan panjang boleh dipersingkat dengan `// ...` asalkan versi lengkapnya ada di folder `kode/`.
- Perintah terminal ditulis untuk **PowerShell** (lingkungan utama pembaca adalah Windows). Kalau perintahnya berbeda di bash, tampilkan keduanya.

### 5.2 Penamaan

- **Identifier dalam bahasa Inggris:** `Account`, `Customer`, `PurchaseOrder`, `Booking`.
- **Istilah resmi Indonesia tetap dipakai apa adanya** dengan aturan casing bahasa masing-masing: `Nik`, `Npwp`, `Nitku`, `Qris` (PascalCase di C#/Java untuk type dan property, camelCase untuk field/variabel Java dan TypeScript: `nik`, `npwp`).
- **Komentar penjelasan dalam bahasa Indonesia.** Sebutkan juga di materi bahwa di banyak tim komentar ditulis dalam bahasa Inggris.
- **Nama root namespace/package** memakai nama capstone dalam bahasa Inggris:
  - C#: `MiniErp.*` (capstone), `Belajar.<Topik>` (contoh modul).
  - Java: `com.example.corebanking.*` (capstone), `com.example.belajar.<topik>` (contoh modul).
  - TypeScript: nama package `saas-booking` (capstone), `belajar-<topik>` (contoh modul).
- **Nama folder dan file materi** memakai kebab-case bahasa Indonesia, sesuai yang dibuat generator.

### 5.3 Konvensi per bahasa

| | C# | Java | TypeScript |
|---|---|---|---|
| Gaya | Konvensi resmi .NET: PascalCase untuk type dan member publik, `_camelCase` untuk private field | Konvensi Java standar: PascalCase type, camelCase member, package lowercase | camelCase variabel/function, PascalCase type/class, kebab-case nama file (`booking.service.ts`) |
| Wajib | File-scoped namespace, `<Nullable>enable</Nullable>`, `<TreatWarningsAsErrors>` di capstone | Constructor injection, `final` untuk dependency, record untuk DTO | `strict: true`, tanpa `any` kecuali dijelaskan alasannya |
| Format | `dotnet format` + `.editorconfig` | Format default IntelliJ IDEA (4 spasi) | Mengikuti default template `nest new` versi terbaru |

### 5.4 Uang, waktu, dan data

- **Uang tidak pernah memakai floating-point.** Pakai `decimal` (C#), `BigDecimal` (Java), atau minor unit `bigint`/integer atau library desimal (TypeScript). Pembulatan selalu eksplisit.
- **Waktu disimpan dalam UTC** dan dikonversi ke zona waktu Indonesia (`Asia/Jakarta`, `Asia/Makassar`, `Asia/Jayapura`) hanya saat ditampilkan. Kode yang bergantung pada waktu memakai abstraksi yang bisa diganti saat test: `TimeProvider` (C#), `Clock` (Java), atau parameter clock/injected provider (TypeScript).
- **Semua data contoh fiktif.** Nama orang memakai nama Indonesia generik. NIK, NPWP, dan nomor rekening memakai pola yang jelas palsu (mis. NIK `3171000000000001`). Domain memakai `example.com` atau `*.test`. Jangan memakai nama perusahaan nyata sebagai entitas fiktif.
- **Tidak ada secret sungguhan** di repository. Pakai `.env.example` dan nilai placeholder seperti `ganti-dengan-secret-anda`.

### 5.5 Dependency

- Versi dependency di-pin secara eksplisit (tanpa wildcard atau range terbuka) dan disebutkan di README folder kode.
- Library dengan lisensi komersial atau yang baru berubah lisensinya (mis. MediatR, AutoMapper, MassTransit v9, FluentAssertions v8, QuestPDF untuk perusahaan dengan pendapatan di atas ambang tertentu) **tidak dipakai di jalur utama**. Bahas sebagai catatan, dan cek ulang status lisensinya saat menulis.

### 5.6 Struktur folder kode

```text
NN-nama-modul/
├── README.md        # materi
├── kode/            # project contoh, bisa dibuka dan di-run langsung
│   └── README.md    # prasyarat, cara run, cara test, versi dependency
└── solusi/          # solusi latihan, satu subfolder per latihan
    └── latihan-1/
```

README di folder `kode/` minimal berisi: prasyarat (termasuk service dari `infra/` yang perlu dijalankan), perintah run, perintah test, dan hasil yang diharapkan.

---

## 6. Diagram

- Pakai **Mermaid** agar dirender di GitHub dan VS Code. Jangan memakai gambar untuk diagram yang bisa dibuat dengan Mermaid.
- Jenis yang dianjurkan: `flowchart` untuk alur, `sequenceDiagram` untuk interaksi request, `classDiagram` untuk struktur OOP, `erDiagram` untuk schema database, `stateDiagram-v2` untuk state machine.
- Label boleh campuran bahasa Indonesia dan istilah teknis Inggris. Satu diagram fokus pada satu gagasan dan idealnya tidak lebih dari ±12 node.

---

## 7. Latihan dan solusi

- Setiap modul berisi 3–6 latihan, berjenjang: **Dasar**, **Menengah**, **Tantangan**.
- Setiap latihan punya **kriteria selesai** yang bisa dicek sendiri ("test di `solusi/latihan-2` lulus", "endpoint mengembalikan 409 saat ...").
- Solusi ada di `solusi/latihan-N/`, berupa project yang lulus test, dengan README singkat yang menjelaskan *kenapa* solusinya begitu, bukan hanya *apa*.

---

## 8. Referensi

- Utamakan dokumentasi resmi: learn.microsoft.com, docs.spring.io, docs.nestjs.com, dokumentasi resmi library, RFC, dan regulator (BI, OJK, DJP, Kemenkes) untuk topik integrasi Indonesia.
- Artikel atau blog hanya sebagai bacaan lanjutan, bukan sumber klaim faktual.
- Tulis referensi sebagai daftar tautan dengan judul yang jelas.

---

## 9. Alur kerja dan status

1. Saat mulai menulis modul, salin dulu daftar "Cakupan yang direncanakan" dari kerangka sebagai acuan Tujuan pembelajaran. Setelah itu **hapus baris `<!-- kerangka:stub -->`** di baris pertama README modul, lalu tambahkan `<!-- status:draft -->`.
2. Tulis materi, project `kode/`, dan `solusi/`.
3. Jalankan build dan test semua project di modul tersebut.
4. Periksa daftar di bagian 10.
5. Hapus `<!-- status:draft -->` bila modul sudah selesai direview.
6. Jalankan `node scripts/generate-kerangka.mjs` untuk memperbarui status di SILABUS dan README bagian.

Generator tidak pernah menimpa file yang penanda stub-nya sudah dihapus.

---

## 10. Daftar periksa sebelum modul dianggap selesai

- [ ] Semua bagian template terisi (atau dihapus dengan alasan yang jelas).
- [ ] Tujuan pembelajaran bisa diukur dan semuanya terjawab di isi modul.
- [ ] Semua butir cakupan modul di `scripts/silabus-data.mjs` terbahas (atau silabus-data diperbarui lalu generator dijalankan), dan **Estimasi** sama dengan nilai `jam` di silabus-data.
- [ ] Setiap istilah baru didefinisikan dan ada di glosarium.
- [ ] Istilah mengikuti bagian 2 (tidak ada terjemahan paksa, imbuhan memakai tanda hubung).
- [ ] Semua project di `kode/` dan `solusi/` lulus build dan test, dan perintahnya ada di README.
- [ ] Potongan kode di materi sama dengan isi file di `kode/`.
- [ ] Ada minimal satu callout **Di production** dan satu **Jebakan** yang relevan.
- [ ] Versi, nama API, dan klaim faktual sudah dicek ke dokumentasi resmi, dan referensinya dicantumkan.
- [ ] Tidak ada data pribadi sungguhan, secret, atau nama perusahaan nyata sebagai entitas fiktif.
- [ ] Tautan navigasi (sebelumnya/berikutnya) masih berfungsi.
- [ ] `node scripts/generate-kerangka.mjs` sudah dijalankan.
