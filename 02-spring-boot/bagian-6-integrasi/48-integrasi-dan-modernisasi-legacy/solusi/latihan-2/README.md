# Solusi Latihan 2 — PAN & PIN Log Masker

Masking DE2 PAN (6 awal, 4 akhir) dan redaksi penuh DE52 PIN block agar tidak bocor di log.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea PanPinLogMasker.java
```
