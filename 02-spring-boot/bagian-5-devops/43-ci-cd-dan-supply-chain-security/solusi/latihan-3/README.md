# Solusi Latihan 3 — Cosign & SBOM Verifier

Memastikan hanya container image bertanda tangan `cosign`, dilengkapi SBOM, dan memakai digest `@sha256:` yang diizinkan ke production.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea CosignSbomVerifier.java
```
