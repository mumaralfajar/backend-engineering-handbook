# Solusi Latihan 4 — Feature Flag Rollout Guard

Mengaktifkan fitur baru secara bertahap hanya pada cabang pilot (`901` Jakarta) sebelum rilis nasional.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea FeatureFlagRolloutGuard.java
```
