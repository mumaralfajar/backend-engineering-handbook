# Solusi · Latihan 4 · Rekursi Paket Layanan Bertingkat (TypeScript)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node .\src\paket-bertingkat.ts
node --test "test/*.test.ts"
```

## Kenapa solusinya begini

- **Base case** tercapai otomatis saat properti opsional `anak` bernilai `undefined` atau array kosong (`node.anak ?? []`).
- **Guard `kedalaman > maksKedalaman`** mencegah kesalahan desain pohon paket berantai jatuh ke `RangeError: Maximum call stack size exceeded` tanpa pesan yang bermakna (`exit code 2`).
