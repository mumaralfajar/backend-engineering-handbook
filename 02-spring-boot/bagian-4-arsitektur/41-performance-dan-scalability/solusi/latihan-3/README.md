# Solusi Latihan 3 — HikariCP Pool Advisor

Menghitung ukuran `maximum-pool-size` HikariCP optimal sesuai rumus `cpuCores * 2 + 2` dengan batas atas keras 20 koneksi per instance.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea HikariPoolAdvisor.java
```
