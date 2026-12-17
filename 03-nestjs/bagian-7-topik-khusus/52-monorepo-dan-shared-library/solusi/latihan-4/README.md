# Solusi Latihan 4 — Shared Contract Envelope

Validasi envelope event NATS lintas service (`eventId`, `type`, `version`, `tenantId`) agar consumer dan producer berbagi kontrak yang konsisten.

```powershell
node --test .\shared-contract-envelope.test.ts
```
