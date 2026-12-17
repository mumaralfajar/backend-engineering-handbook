# Solusi Latihan 4 — Posting SLO Evaluator

Mengevaluasi kepatuhan SLO Bank Kenari (`success >= 99.5%` dan `p95 <= 300 ms`) per jendela 1 jam.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea PostingSloEvaluator.java
```
