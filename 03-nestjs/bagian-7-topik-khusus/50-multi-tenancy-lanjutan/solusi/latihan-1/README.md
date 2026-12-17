# Solusi Latihan 1 — Tenant Resolution Anti-Spoofing

Cocokkan header `X-Tenant-Slug` atau subdomain dengan klaim JWT dan tolak bila berbeda.

```powershell
node --test .\tenant-resolution.test.ts
```
