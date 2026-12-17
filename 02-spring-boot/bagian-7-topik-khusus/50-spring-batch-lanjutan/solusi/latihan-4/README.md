# Solusi Latihan 4 — EOD Reconciliation Gate

Tahan majunya business date dan tandai `COMPLETED_WITH_EXCEPTIONS` bila ada selisih GL.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea EodReconciliationGate.java
```
