# Solusi Latihan 3 — Payment State Machine

Lindungi status pembayaran dari webhook yang datang tidak berurutan agar `PAID` tidak pernah mundur menjadi `EXPIRED`.

```powershell
node --test .\payment-state-machine.test.ts
```
