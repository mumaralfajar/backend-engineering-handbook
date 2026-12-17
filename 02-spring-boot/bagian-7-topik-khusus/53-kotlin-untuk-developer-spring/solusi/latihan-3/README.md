# Solusi Latihan 3 — All-Open Proxy Validator

Periksa apakah class beranotasi `@Transactional` sudah bersifat `open` (tidak `final`) untuk CGLIB proxy.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea AllOpenProxyValidator.java
```
