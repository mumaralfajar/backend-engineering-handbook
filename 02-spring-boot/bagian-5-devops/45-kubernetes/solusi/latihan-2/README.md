# Solusi Latihan 2 — OpenShift UID Guard

Memverifikasi kesiapan container Spring Boot untuk dijalankan oleh OpenShift SCC `restricted-v2` dengan UID acak non-root.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea OpenShiftUidGuard.java
```
