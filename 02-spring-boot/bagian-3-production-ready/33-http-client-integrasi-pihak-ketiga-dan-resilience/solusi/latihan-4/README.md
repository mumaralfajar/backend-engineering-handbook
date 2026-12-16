# Solusi Latihan 4 · `SelectiveRetryPolicy`

Membatasi retry hanya pada status transient (`502`, `503`, `504`) dan mewajibkan keberadaan `Idempotency-Key`.

```powershell
java -ea SelectiveRetryPolicy.java
```
