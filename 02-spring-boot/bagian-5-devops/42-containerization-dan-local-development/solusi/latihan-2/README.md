# Solusi Latihan 2 — Image Size Budget Guard

Memastikan ukuran image aplikasi utama Bank Kenari tidak melebihi batas anggaran `350 MB`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ImageSizeBudgetGuard.java
```
