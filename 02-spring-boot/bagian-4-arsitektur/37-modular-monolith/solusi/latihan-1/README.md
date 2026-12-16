# Solusi Latihan 1 — Detector Akses Package `internal`

Memeriksa apakah sebuah dependensi lintas modul melanggar enkapsulasi sub-package `internal`, sambil tetap mengizinkan akses internal di dalam modul yang sama.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ModulithPackageRule.java
```
