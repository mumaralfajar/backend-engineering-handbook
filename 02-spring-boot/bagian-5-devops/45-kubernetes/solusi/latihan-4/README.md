# Solusi Latihan 4 — EOD Single-Run Guard

Menjamin hanya ada satu eksekusi EOD per `businessDate` meskipun aplikasi berjalan di 2 replika Pod Kubernetes.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea EodCronJobSingleRunGuard.java
```
