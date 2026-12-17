# Solusi Latihan 2 — OWASP CVE Threshold Check

Menggagalkan build CI apabila terdapat dependency dengan skor CVSS >= 7.0 tanpa waiver terdokumentasi.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea OwaspCveThresholdCheck.java
```
