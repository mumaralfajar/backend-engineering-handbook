# Solusi Latihan 3 — Deteksi Circular Dependency

Mendeteksi siklus dependensi antar-modul dengan DFS tiga warna (`UNVISITED`, `VISITING`, `VISITED`) agar struktur modular monolith tetap asiklik.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea CycleFreeModuleGraph.java
```
