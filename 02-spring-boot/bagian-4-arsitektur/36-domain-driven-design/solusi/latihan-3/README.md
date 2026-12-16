# Solusi Latihan 3 — Proteksi Invariant AccountAggregate

Menjaga invariant saldo non-negatif (`BR-04`) dan batas debit harian Rp 10.000.000 (`BR-08`) langsung di dalam method `debit()`, sekaligus menerbitkan `DebitPostedEvent` tanpa setter saldo publik.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea AccountAggregateGuard.java
```
