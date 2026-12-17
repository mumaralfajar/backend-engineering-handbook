# Solusi Latihan 1 — Layered Dockerfile Auditor

Memverifikasi `Dockerfile` Spring Boot memiliki multi-stage `builder`/`runner`, ekstraksi layer JAR, dan user non-root `USER appuser`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea LayeredDockerfileAuditor.java
```
