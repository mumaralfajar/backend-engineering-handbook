# Solusi Latihan 4 — SNAP External ID Registry

Tegakkan keunikan `X-EXTERNAL-ID` per `(partnerId, businessDate)` dan kembalikan kode respons 7 digit (`2001700` vs `4091701`).

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SnapExternalIdRegistry.java
```
