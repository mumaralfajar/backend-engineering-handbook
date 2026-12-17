# Solusi Latihan 3 — Bounded Retained Cache

Batasi entri cache dengan eviction LRU agar tidak terjadi memory leak di Old Generation.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea BoundedRetainedCache.java
```
