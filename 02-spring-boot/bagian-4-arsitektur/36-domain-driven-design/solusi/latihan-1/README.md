# Solusi Latihan 1 — Value Object Money Immutable

Memodelkan `Money` sebagai Java `record` immutable yang melakukan normalisasi skala desimal (`2` angka di belakang koma) dan menolak nominal negatif maupun operasi lintas mata uang.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea MoneyValueObject.java
```
