# Solusi Latihan 2 — Outbox CDC Router

Simulasi ketahanan Debezium CDC Outbox: ketika connector CDC di-pause sementara, event tetap aman di tabel outbox dan otomatis terkirim saat CDC aktif kembali.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea OutboxCdcRouter.java
```
