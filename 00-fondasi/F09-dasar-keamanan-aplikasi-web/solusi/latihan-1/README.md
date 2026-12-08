# Solusi · Latihan 1 · Membaca isi JWT

Menjawab Latihan 1 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x (minimal 24.7) | `node --version` |

Solusi ini mengimpor kode dari folder [`kode/`](../../kode/README.md), jadi jangan memindahkan foldernya sendirian.

## Menjalankan

Solusi ini berupa function yang dijalankan lewat test.

## Menguji

Dari folder `solusi/latihan-1/`:

```powershell
node --test
```

Hasil yang diharapkan: semua test lulus (`fail 0`).

## Struktur

```text
latihan-1/
├── package.json
├── src/
└── test/
```

## Kenapa solusinya begini

Fungsi `inspectJwt` tidak menerima secret sama sekali. Itu intinya: payload JWT hanya di-encode dengan base64url, jadi siapa pun yang memegang token bisa membacanya. Signature mencegah isi token diubah, bukan mencegah isi token dibaca.

Field `verified: false` disertakan sebagai pengingat di kode pemanggil. Fungsi seperti ini berguna untuk debugging, tetapi tidak boleh dipakai untuk menentukan siapa pengguna atau apa haknya.

Jawaban bagian klasifikasi:

| Kasus | Jawaban | Alasan |
|---|---|---|
| Header `Authorization: Basic ...` | Encoding (base64) | Bisa dibalik tanpa key. Aman hanya bila lewat HTTPS |
| Password pengguna di database | Hashing khusus password | Aplikasi tidak perlu tahu password aslinya |
| Nomor rekening yang harus ditampilkan lagi | Encryption | Harus bisa dikembalikan, tetapi hanya oleh pemegang key |
| Checksum file unduhan | Hashing (mis. SHA-256) | Memeriksa integritas, bukan merahasiakan |
| Gambar kecil di dalam JSON | Encoding (base64) | Hanya soal format transport |

## Versi dependency

Tidak ada dependency. Hanya modul bawaan Node.js.
