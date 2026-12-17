# Solusi Latihan 3 — RPO & RTO Compliance Check

Memverifikasi hasil restore drill Bank Kenari terhadap target `RPO <= 15 menit` dan `RTO <= 60 menit`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea RpoRtoComplianceCheck.java
```
