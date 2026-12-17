# Solusi Latihan 4 — SemVer Release Guard

Memvalidasi tag rilis Git sesuai konvensi `vMAJOR.MINOR.PATCH` sebelum memicu workflow release.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SemVerReleaseGuard.java
```
