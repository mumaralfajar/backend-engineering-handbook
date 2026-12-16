# Solusi Latihan 2 — Value Object Nomor Rekening Luhn

Validasi checksum Luhn 10 digit (`BR-36`) di dalam compact constructor `AccountNumber` memastikan tidak ada nomor rekening salah ketik yang lolos ke domain core banking.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea AccountNumberLuhnVo.java
```
