# Solusi Latihan 1 — Expand/Contract Migration Guard

Menolak SQL destruktif (`DROP COLUMN`, `RENAME COLUMN`) pada fase Expand agar zero-downtime rolling update tetap aman.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ExpandContractMigrationGuard.java
```
