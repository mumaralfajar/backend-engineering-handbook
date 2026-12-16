# Solusi Latihan 3 · `ExponentialBackoffQueue`

Menghitung jeda backoff eksponensial (`baseMs * 2^attempt`) dan memindahkan item yang gagal melewati batas percobaan ke DLQ.

```powershell
java -ea ExponentialBackoffQueue.java
```
