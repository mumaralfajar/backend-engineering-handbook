# Solusi · Latihan 4 · Kasir Booking `readline/promises` & Integer Sen (TypeScript)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
node .\src\kasir-booking.ts "Nadia Putri" "Foto Katalog 2 Jam" 500000 0 "2026-12-10T05:00:00Z"
node --test "test/*.test.ts"
```

Atau memakai `stdin` interaktif:

```powershell
@"
Nadia Putri
Foto Katalog 2 Jam
500000
0
2026-12-10T05:00:00Z
"@ | node .\src\kasir-booking.ts
```

## Kenapa solusinya begini

- **Seluruh aritmetika tarif, potongan, dan PPN berjalan di integer sen** memakai `Math.trunc` supaya tidak pernah muncul angka pecah desimal `0.00000004`.
- **`rl.close()` di blok `finally`** memastikan proses Node.js langsung berhenti bersih meski input yang diberikan gagal validasi.
