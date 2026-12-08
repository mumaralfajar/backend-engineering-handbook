# Solusi · Latihan 2 · Menghapus jadwal

Jawaban untuk Latihan 2 di [materi modul](../../README.md).

## Menjalankan dan menguji

Dari folder ini (butuh Node.js 26, tanpa `npm install`):

```powershell
npm start   # server di http://localhost:3000
npm test
```

Hasil yang diharapkan: 2 test lulus, 0 gagal.

## Kenapa solusinya begini

- **`204 No Content`** dipakai karena penghapusan berhasil dan tidak ada yang perlu dikirim balik.
- **Penghapusan kedua membalas `404`**, dan itu tetap idempotent. Idempotent berbicara tentang efek di server (jadwal itu tidak ada), bukan keharusan status code selalu sama.
- **ID memakai counter terpisah.** Misalkan ada jadwal 1 dan 2, lalu jadwal 1 dihapus. Dengan `jadwal.length + 1`, jadwal berikutnya mendapat ID 2 yang sudah dipakai. Di database, pekerjaan ini diserahkan ke sequence atau UUID.
- **`405` untuk method lain** disertai `Allow`, supaya client tahu apa yang didukung.

## Versi dependency

Tidak ada package pihak ketiga.
