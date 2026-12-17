# Solusi Latihan 1 — GC Pause Analyzer

Hitung p99 durasi pause GC dari daftar sampel dan tandai pelanggaran SLO > 200 ms.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea GcPauseAnalyzer.java
```
