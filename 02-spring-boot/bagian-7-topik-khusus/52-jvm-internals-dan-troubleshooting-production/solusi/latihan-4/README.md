# Solusi Latihan 4 — Jcmd Diagnostic Planner

Pilih subcommand `jcmd` (`GC.heap_dump`, `Thread.print`, `JFR.start`) sesuai gejala insiden.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea JcmdDiagnosticPlanner.java
```
