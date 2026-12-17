# Solusi Latihan 4 — Reactive Pipeline Error Fallback

Terapkan pola `onErrorResume` untuk mengembalikan nilai fallback aman saat upstream gagal.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ReactivePipelineErrorFallback.java
```
