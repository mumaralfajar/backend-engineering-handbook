# Solusi · Latihan 3 · Union, Intersection (`&`), `unknown`, `never`, dan Type Narrowing (`is`)

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\test\*.test.ts
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 3 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `src/utility-mapped-conditional.ts`
- `test/utility-mapped-conditional.test.ts`
- `tsconfig.json`
