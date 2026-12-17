# Solusi Latihan 3 — `.dockerignore` Policy Check

Memastikan `.dockerignore` mengecualikan direktori `target/`, `.git/`, dan file `.env`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea DockerIgnorePolicyCheck.java
```
