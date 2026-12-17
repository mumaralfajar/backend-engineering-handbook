# Solusi Latihan 2 — Banking Log Masker

Menyensor 12 digit awal NIK pada log JSON sehingga 16 digit NIK lengkap tidak pernah tercetak di Loki (`J-17`).

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea BankingLogMasker.java
```
