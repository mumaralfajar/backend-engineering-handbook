# Solusi · Latihan 2 · Keamanan key prototype dengan Map dan cache WeakMap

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
- `src/peta-layanan.ts`
- `test/peta-layanan.test.ts`
- `tsconfig.json`
