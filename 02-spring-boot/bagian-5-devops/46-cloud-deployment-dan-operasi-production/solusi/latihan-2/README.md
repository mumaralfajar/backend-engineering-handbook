# Solusi Latihan 2 — ShedLock EOD Coordinator

Menjamin hanya satu instance Pod yang memperoleh lock eksekusi EOD untuk `businessDate` tertentu.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ShedLockEodCoordinator.java
```
