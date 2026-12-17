# Solusi Latihan 2 — Thread Dump Deadlock Scanner

Deteksi siklus `WAITING_FOR` antar-thread pada graph lock sederhana.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ThreadDumpDeadlockScanner.java
```
