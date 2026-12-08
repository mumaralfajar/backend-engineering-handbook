# Solusi · Latihan 2 · Menutup celah akses invoice

Menjawab Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x (minimal 24.7) | `node --version` |

Solusi ini mengimpor kode dari folder [`kode/`](../../kode/README.md), jadi jangan memindahkan foldernya sendirian.

## Menjalankan

Solusi ini berupa function yang dijalankan lewat test.

## Menguji

Dari folder `solusi/latihan-2/`:

```powershell
node --test
```

Hasil yang diharapkan: semua test lulus (`fail 0`).

## Struktur

```text
latihan-2/
├── package.json
├── src/
└── test/
```

## Kenapa solusinya begini

Kode awal hanya memeriksa "sudah login" (authentication), lalu mengembalikan invoice apa pun yang ID-nya diminta. Solusinya memeriksa hak atas **object tersebut** (authorization) memakai `canViewInvoice`, sehingga aturan akses ada di satu tempat dan bisa di-test tanpa server.

Invoice milik orang lain dijawab 404, sama dengan invoice yang tidak ada. Kalau dibedakan menjadi 403, penyerang bisa memetakan ID mana yang valid. Sebagian tim memilih 403 karena lebih mudah di-debug; yang penting pilihannya disadari dan konsisten.

## Versi dependency

Tidak ada dependency. Hanya modul bawaan Node.js.
