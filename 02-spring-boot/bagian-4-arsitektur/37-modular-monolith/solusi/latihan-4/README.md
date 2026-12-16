# Solusi Latihan 4 — Facade Public API Modul

Menyembunyikan `InternalAccountTable` di balik `AccountPublicFacade` sehingga modul eksternal hanya berinteraksi melalui kontrak bisnis `debitIfSufficient` dan `checkBalance`.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ModuleApiFacade.java
```
