# Solusi Latihan 3 — RLS Transaction Guard

Wajibkan `isLocal = true` pada `set_config` serta tolak koneksi yang memiliki hak `BYPASSRLS`.

```powershell
node --test .\rls-tx-config.test.ts
```
