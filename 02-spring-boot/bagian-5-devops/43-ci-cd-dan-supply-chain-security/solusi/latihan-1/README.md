# Solusi Latihan 1 — JaCoCo Coverage Gate

Memastikan coverage baris package `domain` minimal `80%` sebelum pull request diizinkan merge.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea JacocoCoverageGate.java
```
