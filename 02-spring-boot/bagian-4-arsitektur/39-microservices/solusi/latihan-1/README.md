# Solusi Latihan 1 — Saga Orchestrator dengan Kompensasi

Mendemonstrasikan Saga orchestration transfer BI-FAST dengan kompensasi `RELEASE_HOLD` ketika pengiriman ke gateway eksternal gagal.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea BiFastSagaOrchestrator.java
```
