# Solusi Latihan 1 — GraphQL Batch Loader

Menghilangkan masalah N+1 query pada GraphQL dengan mengumpulkan ID nasabah dan melakukan satu pemanggilan batch (`dbQueryCount <= 2`).

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea GraphQlBatchLoader.java
```
