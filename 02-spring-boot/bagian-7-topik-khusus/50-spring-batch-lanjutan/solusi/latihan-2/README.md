# Solusi Latihan 2 — Restartable EOD JobRepository

Lewati step yang sudah `COMPLETED` saat job di-restart setelah crash.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea RestartableEodJobRepository.java
```
