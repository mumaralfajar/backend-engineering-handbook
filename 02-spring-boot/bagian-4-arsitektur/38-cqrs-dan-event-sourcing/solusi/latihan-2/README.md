# Solusi Latihan 2 — Pemisahan Command & Query Handler

Memisahkan handler `DepositCommand` (mengubah state tanpa mengembalikan data domain) dan `BalanceQuery` (membaca read model secara read-only).

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea CommandQuerySeparator.java
```
