# Solusi Latihan 1 — Event Loop Order

Buktikan urutan eksekusi microtask (`process.nextTick`, `Promise.resolve`) terhadap macrotask `setTimeout(..., 0)` dan `setImmediate`.

```powershell
node --test .\event-loop-order.test.ts
```
