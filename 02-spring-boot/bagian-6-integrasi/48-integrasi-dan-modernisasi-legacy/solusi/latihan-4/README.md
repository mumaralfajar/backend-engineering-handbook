# Solusi Latihan 4 — SFTP Settlement Reconciler

Rekonsiliasi baris CSV settlement BI-FAST terhadap ledger internal dan laporkan selisih nominal.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SftpSettlementReconciler.java
```
