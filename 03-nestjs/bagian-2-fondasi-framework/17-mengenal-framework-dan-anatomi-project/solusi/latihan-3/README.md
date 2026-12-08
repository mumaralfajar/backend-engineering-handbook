# Solusi Latihan 3 · Enkapsulasi Modul & Perhitungan DP `BR-17`

## Kenapa solusi ini didesain demikian

1. Provider NestJS bersifat privat di dalam modulnya secara bawaan; `DepositModule` hanya bisa meng-inject `CatalogService` karena `CatalogModule` mendaftarkannya secara eksplisit di `exports: [CatalogService]`.
2. Rumus DP aturan `BR-17` memakai aritmetika `bigint` murni (`(price * pct + 99_999n) / 100_000n * 1_000n`) lalu dibatasi maksimal `price` agar pembulatan ke atas kelipatan Rp1.000 bebas floating-point.
3. Nominal rupiah utuh di-serialize eksplisit dengan `.toString()` di DTO HTTP agar `JSON.stringify` tidak melempar `TypeError`.

## Cara menguji

```powershell
pnpm --dir .\solusi exec tsc -p .\latihan-3\tsconfig.json --noEmit
pnpm --dir .\solusi exec vitest run latihan-3
```
