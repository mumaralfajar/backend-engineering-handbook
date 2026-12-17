# Bank soal interview: ASP.NET Core

> **Bagian:** 05 · Lampiran · 24 pertanyaan teknis bertingkat (Junior, Mid, Senior/Staff) + 2 studi kasus system design untuk persiapan interview backend .NET / ASP.NET Core di Indonesia.

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

---

## Bagian A — Level Junior (8 soal)

1. **Apa perbedaan `AddSingleton`, `AddScoped`, dan `AddTransient` di DI ASP.NET Core?**
   - **Jawaban kunci:** `Singleton` dibuat sekali per aplikasi, `Scoped` dibuat sekali per HTTP request (atau per `IServiceScope`), dan `Transient` dibuat baru setiap kali di-resolve. `DbContext` default-nya `Scoped` karena menyimpan state unit-of-work dan tidak thread-safe.
   - **Red flag:** Menjawab "semua service sebaiknya `Singleton` biar hemat memori" tanpa memahami captive dependency.

2. **Kenapa urutan pemanggilan `app.Use*()` di `Program.cs` penting?**
   - **Jawaban kunci:** Middleware berjalan seperti model Russian Doll sesuai urutan registrasi. Exception handler harus paling luar, `UseRouting()` sebelum `UseAuthentication()`/`UseAuthorization()`, dan CORS sebelum endpoint.
   - **Red flag:** Tidak tahu perbedaan middleware dan endpoint filter.

3. **Apa fungsi `CancellationToken` di Minimal API atau Controller, dan dari mana asalnya?**
   - **Jawaban kunci:** `CancellationToken` otomatis di-bind dari `HttpContext.RequestAborted`. Jika client memutus koneksi, token berubah menjadi cancelled sehingga query EF Core atau `HttpClient` bisa dibatalkan lebih awal dan melepas thread/koneksi DB.

4. **Apa perbedaan `IEnumerable<T>` dan `IQueryable<T>` saat dipakai bersama EF Core?**
   - **Jawaban kunci:** `IQueryable<T>` membangun expression tree yang diterjemahkan menjadi SQL di database (`.Where()` dieksekusi di DB). `IEnumerable<T>` menarik seluruh baris ke memori aplikasi terlebih dahulu baru memfilter di C#.

5. **Apa manfaat `AsNoTracking()` di EF Core dan kapan tidak boleh dipakai?**
   - **Jawaban kunci:** Untuk query read-only, `AsNoTracking()` menonaktifkan snapshot di `ChangeTracker` sehingga menghemat CPU dan RAM. Tidak boleh dipakai jika entity akan dimodifikasi lalu disimpan dengan `SaveChangesAsync()`.

6. **Bagaimana cara mengelola konfigurasi rahasia di lokal vs production pada .NET?**
   - **Jawaban kunci:** Lokal memakai `dotnet user-secrets` atau `.env` yang di-gitignore, sedangkan production memakai environment variables, Azure Key Vault / AWS Secrets Manager, atau Kubernetes Secrets—diakses lewat `IOptions<T>` / `IOptionsMonitor<T>`.

7. **Apa perbedaan `Results.Problem` / Problem Details (RFC 9457) dengan JSON error ad-hoc?**
   - **Jawaban kunci:** RFC 9457 menstandarkan field `type`, `title`, `status`, `detail`, `instance`, plus extension seperti `traceId` sehingga client frontend dan monitoring mudah mem-parsing error secara konsisten.

8. **Kenapa `HttpClient` tidak boleh di-`new HttpClient()` di setiap request?**
   - **Jawaban kunci:** Memicu socket exhaustion (`TIME_WAIT`) dan tidak memperbarui DNS record saat IP target berubah. Solusinya memakai `IHttpClientFactory` (typed/named client) yang mengelola pool `HttpMessageHandler`.

---

## Bagian B — Level Mid (8 soal)

9. **Jelaskan masalah Captive Dependency dan cara mencegahnya di ASP.NET Core.**
   - **Jawaban kunci:** Terjadi ketika service `Singleton` meng-inject service `Scoped` (mis. `DbContext`), sehingga service `Scoped` tertahan hidup selamanya. Dicegah dengan mengaktifkan `ValidateScopes` dan `ValidateOnBuild`, serta meng-inject `IServiceScopeFactory` jika `Singleton` sesekali butuh scope baru.

10. **Mengapa memanggil `.Result` atau `.Wait()` pada `Task` di request handler ASP.NET Core berbahaya?**
    - **Jawaban kunci:** Memblokir thread `ThreadPool` sambil menunggu I/O selesai (sync-over-async), yang pada traffic tinggi memicu thread-pool starvation dan lonjakan latency p99 drastis.

11. **Bagaimana menangani optimistic concurrency di EF Core secara aman?**
    - **Jawaban kunci:** Gunakan concurrency token (`[Timestamp]` / `xmin` PostgreSQL / `IsConcurrencyToken()`), tangkap `DbUpdateConcurrencyException`, atau lakukan conditional update atomik dengan `ExecuteUpdateAsync` (`Where(x => x.Version == expected)`).

12. **Apa perbedaan `ExecuteUpdateAsync` / `ExecuteDeleteAsync` dengan pola `Load -> Edit -> SaveChangesAsync`?**
    - **Jawaban kunci:** `ExecuteUpdateAsync` mengirim `UPDATE` SQL langsung ke database tanpa memuat entity ke `ChangeTracker`, jauh lebih cepat untuk bulk update, namun melewati interceptor/change tracker EF Core.

13. **Bagaimana cara membaca raw request body untuk verifikasi HMAC webhook tanpa merusak model binding endpoint?**
    - **Jawaban kunci:** Panggil `context.Request.EnableBuffering()`, baca stream dengan `leaveOpen: true`, lalu reset `context.Request.Body.Position = 0` sebelum memanggil `next()`. Bandingkan HMAC dengan `CryptographicOperations.FixedTimeEquals`.

14. **Bandingkan `WebApplicationFactory<Program>` + Testcontainers dengan EF Core InMemory provider.**
    - **Jawaban kunci:** InMemory provider tidak mendukung SQL constraint, transaksi ACID nyata, `FOR UPDATE`, maupun Global Query Filter secara identik dengan PostgreSQL/SQL Server. `WebApplicationFactory` + Testcontainers menjalankan tes integrasi end-to-end melawan database riil.

15. **Kapan memakai `IHostedService` / `BackgroundService` dengan `Channel<T>` vs message broker eksternal (RabbitMQ/Kafka)?**
    - **Jawaban kunci:** `Channel<T>` cocok untuk antrean in-memory ringan yang boleh hilang jika pod restart (mis. buffered telemetry). Untuk pekerjaan bisnis kritikal (email faktur, posting jurnal, webhook), wajib pakai Outbox + RabbitMQ/Kafka atau Hangfire/Quartz persisten.

16. **Bagaimana menerapkan multi-tenancy di EF Core dengan Global Query Filter tanpa jebakan cache?**
    - **Jawaban kunci:** Jangan pernah meng-hardcode nilai `tenantId` ke model builder; referensikan properti dari `ITenantContext` yang di-inject ke `DbContext` sehingga EF Core mengevaluasi parameter query per instance `DbContext`. Untuk endpoint admin/lintas tenant, pakai `.IgnoreQueryFilters()` secara eksplisit dan teraudit.

---

## Bagian C — Level Senior / Staff (8 soal)

17. **Jelaskan perbedaan `Task<T>` vs `ValueTask<T>` dan kapan `ValueTask<T>` tepat dipakai.**
    - **Jawaban kunci:** `ValueTask<T>` menghindari alokasi heap object `Task` pada hot path yang sering selesai sinkron (misalnya cache hit in-memory). Kekurangannya: tidak boleh di-`await` lebih dari sekali dan tidak boleh diakses `.Result` sebelum selesai.

18. **Apa trade-off mengaktifkan Native AOT (`PublishAot=true`) di .NET 10 untuk aplikasi ASP.NET Core?**
    - **Jawaban kunci:** Keuntungannya cold start <100 ms, RSS memori sangat rendah, dan tidak butuh JIT. Trade-off-nya: reflection dinamis dibatasi (butuh `JsonSerializerContext` source generator untuk JSON, EF Core compiled models, dan tidak kompatibel dengan library berbasis `Reflection.Emit`).

19. **Bagaimana mencegah cache stampede pada Redis caching di ASP.NET Core?**
    - **Jawaban kunci:** Gunakan `HybridCache` (.NET 9/10) yang sudah memiliki perlindungan stampede bawaan, atau pola single-flight (`SemaphoreSlim` keyed per cache key) + jitter pada TTL + fallback stale-while-revalidate.

20. **Bagaimana mendesain Transactional Outbox Pattern di ASP.NET Core + EF Core?**
    - **Jawaban kunci:** Simpan perubahan bisnis dan row baru di tabel `OutboxMessages` dalam satu `SaveChangesAsync()` / transaksi yang sama; worker `BackgroundService` (atau CDC Debezium) melakukan polling `FOR UPDATE SKIP LOCKED`, mempublish ke RabbitMQ/Kafka, lalu menandai `ProcessedAt`.

21. **Bagaimana mendiagnosis lonjakan latency akibat Server GC pause atau thread-pool starvation di production .NET?**
    - **Jawaban kunci:** Kumpulkan metric `dotnet-counters` (`gc-heap-size`, `gen-2-gc-count`, `threadpool-queue-length`, `threadpool-thread-count`) dan trace `dotnet-trace` / OpenTelemetry. Thread-pool queue panjang tanpa CPU 100% menandakan sync-over-async blocking.

22. **Bagaimana mengatur Resource-based Authorization untuk aturan bisnis kompleks (mis. approval purchase order bertingkat)?**
    - **Jawaban kunci:** Definisikan `IAuthorizationRequirement` dan `AuthorizationHandler<TRequirement, PurchaseOrder>`, lalu panggil `IAuthorizationService.AuthorizeAsync(User, order, requirement)` setelah entity dimuat agar otorisasi tetap teruji unit-nya dan terpisah dari controller.

23. **Strategi zero-downtime database migration di EF Core saat deploy rolling update Kubernetes.**
    - **Jawaban kunci:** Terapkan pola Expand-and-Contract: migrasi DDL hanya menambah kolom nullable/tabel baru terlebih dahulu (backward-compatible dengan pod versi lama), deploy kode baru yang menulis ke skema baru, baru hapus kolom lama pada rilis berikutnya.

24. **Apa peran .NET Aspire dalam pengembangan lokal vs deployment production?**
    - **Jawaban kunci:** Di lokal, AppHost Aspire menyatukan startup multi-service, container infra, service discovery, dan dashboard OpenTelemetry dalam satu perintah. Di production, ia menghasilkan manifest/konfigurasi standar untuk Kubernetes atau Azure Container Apps tanpa mengunci runtime aplikasi ke AppHost.

---

## Bagian D — 2 Studi Kasus System Design Mini

1. **Kasus 1 (ERP Inventory Concurrency):** Rancang endpoint potong stok gudang untuk 500 request/detik pada SKU flash-sale yang sama. Jelaskan kombinasi optimistic vs pessimistic locking, idempotency key, dan pencegahan dead-lock SQL Server/PostgreSQL.
2. **Kasus 2 (Idempotent CoreTax / Payment Webhook):** Rancang pipeline penerima webhook pihak ketiga yang menjamin raw-body HMAC constant-time verification, deduplikasi replay via `deliveryId`, penyimpanan atomik ke database, dan pengiriman notifikasi asynchronous ke tim finance.

> [!IMPORTANT]
> **Di production:** Interviewer senior jarang mencari hafalan nama atribut—mereka menguji apakah Anda memahami konsekuensi kegagalan di production (thread-pool starvation, captive dependency, lost update, dan backward-incompatible migration).

> [!WARNING]
> **Jebakan:** Menjawab pertanyaan performa dengan "tinggal tambah RAM/pod" tanpa menjelaskan akar masalah seperti N+1 query, missing `AsNoTracking()`, atau koneksi pool yang habis.

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
