# Solusi · Latihan 4 · Test Double di Vitest: `vi.fn()`, `vi.spyOn()`, `Fake`, dan `vi.mock()` (+ `vi.hoisted()`)

Jawaban untuk Latihan 4 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\test\*.test.ts
```

Atau jalankan seluruh suite modul dari folder `kode/`:

```powershell
pwsh -NoProfile -File ..\..\kode\uji.ps1
```

## Kenapa solusinya begini

- Solusi memisahkan implementasi dan pengujian agar kriteria selesai Latihan 4 terverifikasi secara otomatis tanpa bergantung pada eksekusi manual.
- Berkas utama pada solusi ini:
- `src/kode-promo.ts`
- `test/kode-promo.test.ts`
- `tsconfig.json`
