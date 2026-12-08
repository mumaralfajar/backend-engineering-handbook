# Solusi · Latihan 3 · Logout

Jawaban untuk Latihan 3 di [materi modul](../../README.md).

## Menjalankan dan menguji

Dari folder ini (butuh Node.js 26, tanpa `npm install`):

```powershell
npm start   # server di http://localhost:3000
npm test
```

Hasil yang diharapkan: 1 test lulus, 0 gagal.

## Kenapa solusinya begini

Logout punya dua sisi, dan keduanya diperlukan.

- **Di server**, ID sesi dihapus dari `Map`. Ini yang benar-benar mengakhiri sesi. Orang yang sudah menyalin cookie tidak bisa memakainya lagi.
- **Di client**, `Max-Age=0` meminta browser membuang cookie. Ini kerapian, bukan pengamanan, karena client bisa mengabaikannya. Nama dan `Path` harus sama dengan saat dibuat agar cookie yang tepat tertimpa.
- **Method `POST`, bukan `GET`**, karena logout mengubah state. Dengan `GET`, prefetch browser atau gambar di halaman lain bisa membuat pengguna keluar tanpa sengaja.

## Versi dependency

Tidak ada package pihak ketiga.
