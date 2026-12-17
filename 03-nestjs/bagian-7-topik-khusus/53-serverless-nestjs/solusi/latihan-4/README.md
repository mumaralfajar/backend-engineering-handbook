# Solusi Latihan 4 — Serverless Pool Guard

Tolak konfigurasi serverless jika `maxInstances * poolPerInstance` melebihi kapasitas database.

```powershell
node --test .\serverless-pool-guard.test.ts
```
