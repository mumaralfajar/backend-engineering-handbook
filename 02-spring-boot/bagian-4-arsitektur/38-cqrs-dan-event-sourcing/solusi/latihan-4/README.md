# Solusi Latihan 4 — Rehidrasi dengan Snapshot

Mengoptimalkan replay Event Sourcing dengan memulai perhitungan dari snapshot versi terakhir (`version = 2`) sehingga event lama tidak perlu diputar ulang.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea BalanceSnapshotRehydrator.java
```
