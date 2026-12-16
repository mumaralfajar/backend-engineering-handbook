# Solusi Latihan 3 — Gateway Path Router & Trace ID

Memetakan prefix path API Gateway ke service tujuan sekaligus menjamin header `X-Trace-Id` selalu tersedia untuk distributed tracing.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea GatewayPathRouter.java
```
