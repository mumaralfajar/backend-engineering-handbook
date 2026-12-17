# Solusi Latihan 2 — SNAP Symmetric HMAC Guard

Hitung string-to-sign dengan SHA-256 minified body dan bandingkan `HMAC-SHA512` via `MessageDigest.isEqual`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SnapSymmetricHmacGuard.java
```
