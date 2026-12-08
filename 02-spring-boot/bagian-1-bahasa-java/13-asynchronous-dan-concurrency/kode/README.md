# Kode Modul 13 · Asynchronous & concurrency (Java 25)

Direktori ini memuat kode **Bank Rekaan Nusantara** pada JDK 25: `ExecutorService` + Virtual Threads (`Executors.newVirtualThreadPerTaskExecutor`), `CompletableFuture`, `ReentrantLock` / `AtomicLong` / `ConcurrentHashMap`, `ScopedValue` (JEP 506 — final di Java 25), serta `StructuredTaskScope.open()` (JEP 505 — preview `--enable-preview`).

## Menjalankan verifikasi otomatis

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```
