# Solusi Latihan 4 — Graceful Shutdown Simulator

Simulasi perilaku `server.shutdown=graceful` yang menuntaskan seluruh transaksi aktif sebelum container berhenti.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea GracefulShutdownSimulator.java
```
