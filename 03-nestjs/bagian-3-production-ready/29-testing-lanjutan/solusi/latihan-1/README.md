# Solusi · Latihan 1 · Aturan Cutoff dengan Fake Clock

Jawaban untuk Latihan 1 pada [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node --test .\fake-clock-policy.test.ts
```

## Kenapa solusinya begini

- Menerima `clock: () => Date` sebagai parameter membuat aturan cutoff 2 jam dapat diuji secara deterministik di detik mana pun tanpa `setTimeout`.
- Berkas: `fake-clock-policy.test.ts`.
