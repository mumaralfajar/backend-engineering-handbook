# Solusi Latihan 1 — SNAP Asymmetric Token Verifier

Verifikasi signature `SHA256withRSA` atas `clientKey|X-TIMESTAMP` dan tolak selisih waktu > 5 menit.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SnapAsymmetricTokenVerifier.java
```
