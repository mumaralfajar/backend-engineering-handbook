# Solusi Latihan 4 — STOMP Topic ACL Guard

Memvalidasi langganan topik WebSocket STOMP `/topic/approvals/{branch}` agar supervisor cabang hanya menerima antrean cabangnya sendiri.

Jalankan dengan JDK 25:

```powershell
& (Join-Path $env:JAVA_HOME "bin\java.exe") -ea StompTopicAclGuard.java
```
