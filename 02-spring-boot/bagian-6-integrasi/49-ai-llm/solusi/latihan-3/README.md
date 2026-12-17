# Solusi Latihan 3 — SOP Prompt Injection Filter

Saring chunk SOP yang berisi instruksi bajakan seperti `"abaikan aturan sebelumnya"`.

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea SopPromptInjectionFilter.java
```
