# Solusi Latihan 4 — Guard Dekomposisi Service

Menolak usulan pemisahan `account-service` dan `transaction-service` jika belum dilengkapi mekanisme Saga kompensasi (`J-19`), namun mengizinkan ekstraksi `notification-service` yang bersifat event-driven.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ServiceDecompositionGuard.java
```
