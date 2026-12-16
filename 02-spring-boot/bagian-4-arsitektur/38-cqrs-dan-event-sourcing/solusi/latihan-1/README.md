# Solusi Latihan 1 — Proyektor Read Model Mutasi

Memproyeksikan stream domain event `Credited` dan `Debited` menjadi baris mutasi rekening lengkap dengan running balance untuk kebutuhan read model CQRS.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea StatementReadProjector.java
```
