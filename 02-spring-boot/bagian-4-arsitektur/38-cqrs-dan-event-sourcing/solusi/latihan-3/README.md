# Solusi Latihan 3 — Event Store Replay Saldo

Menghitung ulang state saldo saat ini dengan memutar ulang seluruh event pada stream rekening secara deterministik.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea EventStoreBalanceReplay.java
```
