# Solusi Latihan 2 — Blocking Call Detector

Tolak pemanggilan operasi blocking (`.block()` atau JDBC) ketika berjalan di thread event-loop Netty.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea BlockingCallDetector.java
```
