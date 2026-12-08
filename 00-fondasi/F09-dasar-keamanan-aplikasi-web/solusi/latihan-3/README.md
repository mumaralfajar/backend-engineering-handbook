# Solusi · Latihan 3 · Rehash saat login

Menjawab Latihan 3 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| Node.js | 26.x (minimal 24.7) | `node --version` |

Solusi ini mengimpor kode dari folder [`kode/`](../../kode/README.md), jadi jangan memindahkan foldernya sendirian.

## Menjalankan

Solusi ini berupa function yang dijalankan lewat test.

## Menguji

Dari folder `solusi/latihan-3/`:

```powershell
node --test
```

Hasil yang diharapkan: semua test lulus (`fail 0`).

## Struktur

```text
latihan-3/
├── package.json
├── src/
└── test/
```

## Kenapa solusinya begini

Hash tidak bisa dibalik, jadi database lama tidak bisa dikonversi sekaligus. Satu-satunya saat aplikasi memegang password asli adalah ketika pengguna login, sehingga hash diperbarui tepat setelah verifikasi berhasil.

`needsRehash` membaca algoritma dan parameter dari string hash itu sendiri. Karena itulah format penyimpanan menyertakan keduanya: Anda bisa menaikkan parameter kapan saja tanpa membuat hash lama gagal diverifikasi.

Keterbatasannya: akun yang tidak pernah login tetap memakai hash lama. Tim biasanya memberi tenggat, lalu memaksa reset password untuk akun yang tersisa.

## Versi dependency

Tidak ada dependency. Hanya modul bawaan Node.js.
