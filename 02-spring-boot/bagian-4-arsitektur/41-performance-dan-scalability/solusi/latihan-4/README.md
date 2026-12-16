# Solusi Latihan 4 — Hot Account Sharded Ledger

Mengurangi lock contention pada rekening merchant populer (`J-21`) dengan memecah penulisan ke 8 shard bucket menggunakan `ReentrantLock`.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea HotAccountShardedLedger.java
```
