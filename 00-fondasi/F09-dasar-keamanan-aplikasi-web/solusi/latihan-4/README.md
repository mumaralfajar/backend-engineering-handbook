# Solusi · Latihan 4 · Login yang tahan tebak-tebakan

Menjawab Latihan 4 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x (minimal 24.7) | `node --version` |

Solusi ini mengimpor kode dari folder [`kode/`](../../kode/README.md), jadi jangan memindahkan foldernya sendirian.

## Menjalankan

Solusi ini berupa function yang dijalankan lewat test.

## Menguji

Dari folder `solusi/latihan-4/`:

```powershell
node --test
```

Hasil yang diharapkan: semua test lulus (`fail 0`).

## Struktur

```text
latihan-4/
├── package.json
├── src/
└── test/
```

## Kenapa solusinya begini

- **Pesan seragam** untuk email tidak dikenal, password salah, dan akun yang sedang dibatasi, agar penyerang tidak bisa memetakan akun terdaftar.
- **Dummy hash** membuat email tidak dikenal tetap menjalani perhitungan hash, sehingga selisih waktu respons tidak membocorkan keberadaan akun. Ini mengurangi, bukan menghilangkan, perbedaan waktu.
- **Counter dinaikkan sebelum `await`.** Kalau dinaikkan setelah verifikasi, sepuluh request paralel semuanya melihat hitungan nol.
- **Log berisi event, bukan rahasia.** Password tidak pernah ditulis.

Keterbatasan yang perlu Anda ketahui: counter di memory hilang saat restart dan tidak dibagi antar-instance. Pembatasan hanya per akun juga bisa disalahgunakan untuk mengunci akun orang lain, dan tidak menahan serangan yang mencoba satu password ke banyak akun. Di production, gabungkan dengan batas per IP, MFA, dan penyimpanan bersama. Map `attempts` di sini juga tumbuh terus, jadi butuh masa kedaluwarsa (TTL).

## Versi dependency

Tidak ada dependency. Hanya modul bawaan Node.js.
