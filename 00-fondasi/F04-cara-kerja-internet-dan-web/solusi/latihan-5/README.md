# Solusi · Latihan 5 · CDN mini

Jawaban untuk Latihan 5 di [materi modul](../../README.md).

## Menjalankan dan menguji

Dari folder ini (butuh Node.js 26, tanpa `npm install`):

```powershell
npm start   # origin di port 4001, proxy cache di http://localhost:8080
npm test
```

Hasil yang diharapkan: 4 test lulus, 0 gagal.

## Kenapa solusinya begini

- **Hanya menyimpan bila diizinkan secara eksplisit** (`public` dan `max-age`). Standar HTTP mengizinkan lebih banyak kasus, tetapi untuk cache buatan sendiri, ragu berarti jangan simpan.
- **`private`, `Set-Cookie`, `Vary`, serta request ber-`Cookie` atau `Authorization` tidak di-cache.** Kesalahan di sini membocorkan data satu pengguna ke pengguna lain, jauh lebih mahal daripada cache miss.
- **Jam bisa diganti** lewat opsi `sekarang`, sehingga test kedaluwarsa tidak perlu menunggu.
- **Kunci cache mencakup `Host`**, agar dua domain dengan path sama tidak bertukar isi.

Keterbatasan: cache di memory tanpa batas ukuran, tidak mendukung `ETag`, `s-maxage`, atau invalidasi, dan menampung seluruh body sebelum mengirimnya. Untuk production pakai CDN atau proxy yang matang.

Dengan `npm start`, jalankan `curl.exe -i http://localhost:8080/` dua kali dalam 10 detik: yang pertama `x-cache: MISS`, yang kedua `x-cache: HIT` dengan isi `response asal ke-1` yang sama.

## Versi dependency

Tidak ada package pihak ketiga.
