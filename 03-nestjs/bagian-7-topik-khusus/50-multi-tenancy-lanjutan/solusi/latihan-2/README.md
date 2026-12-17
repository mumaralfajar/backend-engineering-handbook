# Solusi Latihan 2 — CLS Tenant Context

Simpan dan baca `tenantId` secara terisolasi antar-request paralel memakai `AsyncLocalStorage`.

```powershell
node --test .\cls-tenant-context.test.ts
```
