# Solusi Latihan 3 — Prometheus Business Metrics

Memformat metric bisnis `corebanking_transactions_total` dengan label ber-kardinalitas rendah (`type`, `channel`, `status`).

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea PrometheusBusinessMetrics.java
```
