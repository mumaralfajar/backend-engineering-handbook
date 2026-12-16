# Solusi Latihan 4 — Factory JournalEntry Seimbang

Factory `JournalEntry.balanced(...)` menjamin prinsip akuntansi berpasangan: tidak ada entri jurnal yang bisa dibentuk apabila total debit tidak sama dengan total credit.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea BalancedJournalFactory.java
```
