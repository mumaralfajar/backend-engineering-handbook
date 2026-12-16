# Solusi Latihan 2 — Latency Percentile Tracker

Menghitung persentil p50, p95, dan p99 dari sampel latency transaksi untuk memverifikasi kepatuhan terhadap target SLA Bank Kenari (`p95 <= 150 ms`).

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea LatencyPercentileTracker.java
```
