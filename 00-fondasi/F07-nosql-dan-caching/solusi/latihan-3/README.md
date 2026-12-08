# Solusi · Latihan 3 · Negative caching

Jawaban Latihan 3 di [materi modul](../../README.md).

## Prasyarat

Node.js 26.x. Tidak perlu Docker.

## Menjalankan

Solusi ini berupa service dan test, tanpa program demo; menjalankannya berarti menjalankan test.

## Menguji

Dari folder ini:

```powershell
node --test
```

Hasil yang diharapkan:

```text
ℹ tests 3
ℹ pass 3
ℹ fail 0
```

## Kenapa solusinya begini

- **`undefined` dan `null` dibedakan.** `undefined` berarti cache belum tahu, `null` berarti sudah diketahui tidak ada. Kalau keduanya disamakan, negative caching tidak pernah hit.
- **TTL jauh lebih pendek** (5 detik) karena produk bisa dibuat sesaat kemudian. Aplikasi yang bisa membuat produk juga harus menghapus key-nya saat membuat.
- **Ada batasnya.** Penyerang yang meminta SKU acak yang berbeda-beda tetap menembus database dan memenuhi cache. Validasi format input dan rate limiting tetap diperlukan.

## Versi dependency

Tidak ada package pihak ketiga.
