# Solusi Latihan 1 — ISO 8583 ATM Processor

Tangani MTI `0200` (`011000`, `311000`) -> `0210` DE39 (`00`/`51`/`55`/`61`) dan reversal `0420` -> `0430` idempotent.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea Iso8583AtmProcessor.java
```
