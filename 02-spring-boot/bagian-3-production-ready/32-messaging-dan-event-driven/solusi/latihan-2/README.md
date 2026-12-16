# Solusi Latihan 2 · `IdempotentEventConsumer`

Mencatat `eventId` pada himpunan `processed` agar pengiriman ulang (at-least-once) hanya mengeksekusi efek samping satu kali.

```powershell
java -ea IdempotentEventConsumer.java
```
