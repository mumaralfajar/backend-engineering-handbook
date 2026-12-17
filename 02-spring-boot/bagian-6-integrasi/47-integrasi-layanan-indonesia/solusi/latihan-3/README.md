# Solusi Latihan 3 — QRIS EMVCo CRC-16 Generator

Bangun payload TLV QRIS dinamis (`01=12`, `54`) beserta checksum CRC-16/CCITT-FALSE di tag `63`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea QrisEmvcoCrc16Generator.java
```
