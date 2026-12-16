# Solusi Latihan 2 — Event Publication Registry In-Memory

Menunjukkan cara Spring Modulith melacak status pemrosesan event per listener (`PENDING` hingga `COMPLETED`) agar event yang gagal diproses dapat diulang setelah aplikasi pulih.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea EventPublicationRegistry.java
```
