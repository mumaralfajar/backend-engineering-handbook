# Solusi Latihan 1 — Actuator Probe Validator

Memastikan liveness probe, readiness probe, dan `terminationGracePeriodSeconds` dikonfigurasi dengan benar untuk zero-downtime rolling update.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea ActuatorProbeValidator.java
```
