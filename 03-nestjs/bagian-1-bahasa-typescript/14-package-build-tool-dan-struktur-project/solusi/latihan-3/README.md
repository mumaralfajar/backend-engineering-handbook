# Solusi · Latihan 3 · ESM vs CommonJS: Aturan Modern di Node.js 26 + NestJS

Jawaban untuk Latihan 3 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
pnpm test
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 3 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `package.json`
- `src/domain.ts`
- `src/layanan.ts`
- `test/layanan.test.ts`
- `tsconfig.json`
