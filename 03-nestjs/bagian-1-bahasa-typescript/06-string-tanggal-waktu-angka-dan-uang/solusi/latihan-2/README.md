# Solusi · Latihan 2 · Minor unit sen dan bigint untuk perhitungan PPN 11% eksak

Jawaban untuk Latihan 2 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\test\*.test.ts
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 2 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `src/hitung-sen-bigint.ts`
- `test/hitung-sen-bigint.test.ts`
- `tsconfig.json`
