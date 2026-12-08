<!-- status:draft -->
<!--
  TEMPLATE MODUL
  - Salin isi file ini ke README.md modul, menggantikan kerangka (hapus baris <!-- kerangka:stub -\->).
  - Hapus semua komentar panduan seperti ini sebelum modul dianggap selesai.
  - Urutan bagian level ## tidak diubah. Bagian yang tidak relevan boleh dihapus, tetapi jangan menambah bagian ## baru.
  - Aturan lengkap ada di PANDUAN-PENULISAN.md. Level mengikuti aturan di PANDUAN bagian 3.
  - Salin judul modul, baris metadata, dan baris navigasi (← … →) dari kerangka yang dibuat generator, jangan menyusunnya sendiri:
    path-nya sudah benar, termasuk untuk modul pertama/terakhir sebuah bagian. Tambahkan field Level dan hapus field Status di baris metadata itu.
  - Modul Fondasi/Perbandingan: judul "# FNN · Judul" / "# PNN · Judul", metadata "**Bagian:** 00 · Fondasi bersama"
    (atau "04 · Perbandingan") tanpa Track, dan semua tautan ../../../ menjadi ../../ (SILABUS, infra, _template).
-->
# Modul NN · Judul Modul

> **Track:** Nama Track (Bahasa) · **Bagian X:** Nama Bagian · **Level:** Pemula | Menengah | Lanjut · **Estimasi:** ±N jam
>
> **Prasyarat:** [Modul NN-1 · Judul](../NN-1-slug/README.md), service `postgres` dari [infra](../../../infra/README.md) (bila perlu)

<!-- Satu atau dua kalimat: apa yang akan dibangun/dipahami di modul ini dan kenapa itu penting. -->

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

<!-- 3–6 butir, diawali kata kerja yang bisa diukur: menjelaskan, membedakan, membuat, mengonfigurasi, menguji, men-debug. Hindari "memahami" dan "mengetahui". -->

1. Menjelaskan ...
2. Membuat ...
3. Menguji ...

## Konsep

<!--
  - Buka dengan masalah nyata yang diselesaikan topik ini (sebaiknya dari domain capstone track).
  - Jelaskan KENAPA sebelum BAGAIMANA.
  - Pecah menjadi subbagian ### per konsep. Setiap konsep diikuti contoh kecil.
  - Pakai diagram Mermaid bila alur/struktur lebih mudah dipahami secara visual.
  - Definisikan istilah baru saat pertama kali muncul (dan tambahkan ke glosarium).
-->

### Masalah yang diselesaikan

### Konsep 1

```mermaid
flowchart LR
    A[Client] --> B[Endpoint]
```

### Konsep 2

## Praktik

<!--
  - Langkah demi langkah, bernomor, dari project kosong sampai hasil akhir.
  - Setiap langkah: apa yang dilakukan, kode/perintah, lalu hasil yang diharapkan.
  - Code block yang menampilkan isi berkas diawali path file: // File: src/... (blok perintah terminal dan keluaran tanpa path).
  - Perintah terminal untuk PowerShell.
  - Kode lengkap ada di ./kode dan harus lulus build + test.
-->

### Langkah 1 · Menyiapkan project

```powershell
# perintah
```

### Langkah 2 · ...

### Menjalankan dan menguji

```powershell
# perintah run
# perintah test
```

Hasil yang diharapkan:

```text
...
```

## Konvensi & best practice production

<!--
  Apa yang dilakukan tim profesional, dan kenapa. Sebutkan konvensi resmi framework/komunitas.
  Wajib ada minimal satu callout "Di production".
-->

> [!IMPORTANT]
> **Di production:** ...

## Kesalahan umum (anti-pattern)

<!--
  2–5 kesalahan nyata. Format setiap kesalahan: kode salah → akibatnya → kode benar.
  Wajib ada minimal satu callout "Jebakan".
  Ganti penanda bahasa code block sesuai track: csharp/java/typescript.
-->

### 1. Judul kesalahan

```csharp
// File: ... (salah)
```

Akibatnya: ...

```csharp
// File: ... (benar)
```

> [!WARNING]
> **Jebakan:** ...

## Di dunia nyata

<!--
  Konteks industri track ini. Contoh untuk Spring Boot: bagaimana topik ini muncul di sistem perbankan;
  untuk ASP.NET Core: di ERP/sistem internal korporasi; untuk NestJS: di SaaS/startup.
  Boleh menyebut pola umum di industri, jangan mengklaim detail internal perusahaan tertentu.
-->

## Latihan

<!--
  3–6 latihan berjenjang. Setiap latihan punya kriteria selesai yang bisa dicek sendiri.
  Solusi di ./solusi/latihan-N dengan README yang menjelaskan alasannya.
-->

1. **[Dasar]** ...
   - *Kriteria selesai:* ...
2. **[Menengah]** ...
   - *Kriteria selesai:* ...
3. **[Tantangan]** ...
   - *Kriteria selesai:* ...

## Ringkasan

<!-- 4–8 butir poin terpenting. Pembaca yang hanya membaca bagian ini harus tahu inti modul. -->

- ...

## Referensi resmi

<!-- Dokumentasi resmi lebih dulu. Semua klaim faktual (versi, perilaku default, lisensi) harus punya sumber di sini. -->

- [Judul dokumentasi](https://...)

## Checkpoint capstone

<!--
  Mulai Bagian II. Apa yang ditambahkan ke capstone setelah modul ini, beserta kriteria selesainya.
  Rujuk milestone di README capstone track. Hapus bagian ini untuk modul Bagian I, Fondasi, dan Perbandingan.
-->

Terapkan modul ini ke [capstone](../../capstone-xxx/README.md):

- [ ] ...

---

← [NN-1 · Judul sebelumnya](../NN-1-slug/README.md) · [Bagian X](../README.md) · [Silabus](../../../SILABUS.md) · [NN+1 · Judul berikutnya](../NN+1-slug/README.md) →
