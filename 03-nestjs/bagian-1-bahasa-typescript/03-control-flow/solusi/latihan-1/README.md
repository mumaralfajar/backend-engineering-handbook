# Solusi · Latihan 1 · Exhaustive `switch` & Ternary (TypeScript)

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

## Menjalankan & menguji

```powershell
node .\hitung-biaya-metode.ts
node --test ".\*.test.ts"
```

## Kenapa solusinya begini

- **Guard `never` (`assertKanalMustahil`) di cabang `default`** memberi verifikasi exhaustiveness statis saat compile bila kelak kanal baru ditambahkan ke `KanalPembayaran`.
- **Ternary ringkas** pada `"TRANSFER_BANK"` memilih bebas biaya untuk nominal `>= Rp 500.000`.
