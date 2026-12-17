# Solusi Latihan 3 — HPA Replica Calculator

Menghitung target replika HPA berdasarkan rasio utilisasi CPU saat ini terhadap target CPU dalam batas `min..max`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea HpaReplicaCalculator.java
```
