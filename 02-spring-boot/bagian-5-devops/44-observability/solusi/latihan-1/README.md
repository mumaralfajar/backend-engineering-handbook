# Solusi Latihan 1 — Trace ID Propagator

Mengekstrak `traceId` 32 karakter hex dari header W3C `traceparent` untuk diteruskan ke log JSON dan Kafka consumer.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea TraceIdPropagator.java
```
