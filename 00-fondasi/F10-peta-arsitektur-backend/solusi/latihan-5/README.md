# Solusi · Latihan 5 · ADR arsitektur koperasi

Jawaban untuk Latihan 5 di [materi modul F10](../../README.md). Latihan ini studi keputusan, jadi bentuknya dokumen. Koperasi dalam kasus ini fiktif.

## ADR-001: Memulai sebagai modular monolith

**Status:** diusulkan

### Konteks

- Satu tim berisi empat developer, rilis dua minggu sekali.
- Sekitar 200 pengguna internal.
- Modul: anggota, simpanan, pinjaman, laporan. Batasnya belum teruji.
- Pencairan pinjaman mengubah data pinjaman dan simpanan, dan keduanya harus berhasil atau gagal bersama.
- Laporan akhir bulan berat dan memperlambat transaksi harian.
- Asumsi: belum ada orang yang khusus mengurus operasional.

### Pilihan

| Pilihan | Kelebihan | Kekurangan |
|---|---|---|
| Monolith tanpa batas modul | Paling cepat dimulai | Ketergantungan antar-bagian cepat kusut |
| Modular monolith | Satu deploy, transaksi lokal, batas murah diperbaiki | Batas harus dijaga dengan disiplin dan architecture test |
| Microservices | Deploy dan scale per service | Butuh saga untuk pencairan, banyak pipeline, observability terdistribusi |

### Keputusan

Modular monolith dengan satu database relasional dan schema per modul. Modul berkomunikasi lewat interface publik, tidak lewat tabel milik modul lain. Laporan akhir bulan dijalankan oleh worker terpisah dari codebase yang sama, dipicu scheduler, dan membaca dari read replica (salinan database khusus baca) bila pengukuran menunjukkan perlu.

### Konsekuensi

- Pencairan tetap satu transaksi database.
- Semua modul di-deploy bersama. Bug di satu modul bisa menunda rilis modul lain.
- Perlu test yang menolak akses langsung ke internal modul lain.
- Worker laporan menambah satu hal yang harus dipantau.
- Memisahkan proses saja tidak mengurangi beban query di database. Bila database-nya yang menjadi bottleneck, query laporan harus diperbaiki atau dibaca dari replica.

### Kapan ditinjau ulang

- Tim menjadi dua tim atau lebih, dan rilis tertunda lebih dari sekali sebulan karena saling menunggu.
- Satu modul butuh kapasitas atau jadwal rilis yang jauh berbeda, dibuktikan dengan metric.
- Ada ketentuan yang mewajibkan satu bagian dipisahkan.

## Kenapa solusinya begini

Masalah yang nyata di kasus ini adalah laporan berat. Itu bisa ditangani dengan memisahkan **proses** dan, bila perlu, sumber baca, tanpa memecah **service** dan kepemilikan data. Alasan khas microservices (banyak tim yang perlu deploy mandiri) tidak ada. Keputusan sebaliknya bisa saja benar bila faktanya berbeda, karena itu ADR mencantumkan syarat peninjauan.
