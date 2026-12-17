# Bank soal interview: Spring Boot

> **Bagian:** 05 · Lampiran · 24 pertanyaan teknis bertingkat (Junior, Mid, Senior/Staff) + 2 studi kasus system design untuk persiapan interview backend Java / Spring Boot di Indonesia.

← [Lampiran](README.md) · [Silabus](../SILABUS.md)

---

## Bagian A — Level Junior (8 soal)

1. **Apa perbedaan `@Component`, `@Service`, `@Repository`, dan `@Configuration` di Spring?**
   - **Jawaban kunci:** Semuanya menandai class sebagai Spring bean, namun `@Repository` menambahkan translasi exception JDBC/JPA menjadi `DataAccessException` Spring yang konsisten, sementara `@Configuration` memakai CGLIB proxy untuk menjamin pemanggilan antar method `@Bean` tetap mengembalikan instance singleton yang sama.

2. **Bagaimana Spring Boot menentukan konfigurasi otomatis (auto-configuration)?**
   - **Jawaban kunci:** Melalui `@SpringBootApplication` (`@EnableAutoConfiguration`) yang membaca daftar kelas konfigurasi dan mengevaluasi anotasi `@ConditionalOnClass`, `@ConditionalOnMissingBean`, dan `@ConditionalOnProperty` berdasarkan dependency di classpath.

3. **Apa perbedaan constructor injection dengan field injection (`@Autowired` di field)?**
   - **Jawaban kunci:** Constructor injection membuat dependensi eksplisit, mendukung `final` (immutability), mencegah `NullPointerException` saat unit test tanpa container Spring, dan langsung mendeteksi circular dependency saat startup.

4. **Bagaimana cara memetakan error bisnis dan validasi `@Valid` menjadi format RFC 9457?**
   - **Jawaban kunci:** Aktifkan `spring.mvc.problemdetails.enabled=true` dan buat `@RestControllerAdvice` yang mengembalikan `ProblemDetail` dengan `type`, `title`, `status`, `detail`, serta properti tambahan seperti `traceId`.

5. **Apa perbedaan `@RequestParam`, `@PathVariable`, dan `@RequestBody`?**
   - **Jawaban kunci:** `@PathVariable` mengambil segmen URL (`/accounts/{id}`), `@RequestParam` mengambil query string atau form parameter (`?page=1`), dan `@RequestBody` men-deserialize payload HTTP body (JSON) via `HttpMessageConverter` (Jackson).

6. **Kenapa Java `record` sangat direkomendasikan untuk DTO request/response di Spring Boot modern?**
   - **Jawaban kunci:** Ringkas, immutable by default, memiliki `equals`/`hashCode`/`toString` otomatis, dan didukung langsung oleh Jackson serta Bean Validation (`@Valid`).

7. **Apa perbedaan `@OneToMany(fetch = FetchType.LAZY)` vs `EAGER`?**
   - **Jawaban kunci:** `LAZY` menunda query relasi hingga properti diakses; `EAGER` selalu memuat relasi di setiap query dan sering memicu beban besar serta N+1 tak terduga. Praktik terbaik adalah menjaga asosiasi tetap `LAZY` dan memuat relasi eksplisit saat dibutuhkan.

8. **Bagaimana cara membaca properti konfigurasi secara type-safe?**
   - **Jawaban kunci:** Gunakan `@ConfigurationProperties(prefix = "...")` pada Java `record` yang divalidasi dengan `@Validated` dan Bean Validation (`@NotBlank`, `@Positive`), bukan menyebar `@Value("${...}")` di banyak service.

---

## Bagian B — Level Mid (8 soal)

9. **Jelaskan masalah self-invocation pada `@Transactional` dan bagaimana mengatasinya.**
   - **Jawaban kunci:** `@Transactional` bekerja via AOP proxy. Jika method A di dalam class yang sama memanggil `this.methodB()` yang bertanda `@Transactional`, panggilan tidak melewati proxy sehingga transaksi baru/propagation tidak berjalan. Solusinya: pisahkan ke bean lain atau gunakan `TransactionTemplate`.

10. **Mengapa `spring.jpa.open-in-view=false` direkomendasikan di production?**
    - **Jawaban kunci:** OSIV default (`true`) menahan koneksi database HikariCP tetap terbuka sepanjang proses HTTP request termasuk saat serialisasi JSON atau pemanggilan layanan lain—pada traffic tinggi ini cepat menghabiskan connection pool.

11. **Bagaimana mengatasi masalah N+1 query di Spring Data JPA?**
    - **Jawaban kunci:** Gunakan `@EntityGraph`, `JOIN FETCH` di JPQL (hati-hati pagination dengan `JOIN FETCH` koleksi—pakai query terpisah atau slice), atau gunakan interface/record **DTO projection** langsung dari query.

12. **Apa perbedaan optimistic locking (`@Version`) dan pessimistic locking (`PESSIMISTIC_WRITE`)? Kapan memakai masing-masing di core banking?**
    - **Jawaban kunci:** Optimistic (`@Version`) cocok untuk tingkat konflik rendah-sedang; jika bentrok, melemparkan `OptimisticLockingFailureException`. Pessimistic (`SELECT ... FOR UPDATE`) mengunci baris di database sejak awal dan wajib dipakai pada mutasi saldo rekening bersaing tinggi (hot account) dengan urutan penguncian deterministik (mis. sort `accountId` ascending) agar tidak deadlock.

13. **Jelaskan urutan eksekusi `Filter` Servlet vs `SecurityFilterChain` vs `HandlerInterceptor` vs `@ControllerAdvice`.**
    - **Jawaban kunci:** Servlet `Filter` & `SecurityFilterChain` berjalan sebelum `DispatcherServlet`. `HandlerInterceptor.preHandle()` berjalan setelah handler di-resolve oleh `DispatcherServlet` tetapi sebelum controller. `@RestControllerAdvice` menangkap exception dari controller/MVC.

14. **Bagaimana cara menulis integration test database yang cepat dan akurat di Spring Boot 4?**
    - **Jawaban kunci:** Gunakan `@SpringBootTest` + `@Testcontainers` + `@ServiceConnection` untuk menghubungkan PostgreSQL/Redis/Kafka container secara otomatis tanpa menulis dynamic property manual, dan manfaatkan Spring TestContext caching (minimalkan variasi `@MockBean` antar kelas tes).

15. **Bagaimana Spring Boot menerapkan `@Cacheable` tanpa mengembalikan null/stampede ke database?**
    - **Jawaban kunci:** Aktifkan `sync = true` (`@Cacheable(value = "rates", sync = true)`) untuk single-flight locking lokal per JVM saat cache miss, serta atur TTL dan key versioning yang eksplisit di `RedisCacheConfiguration`.

16. **Bagaimana memverifikasi HMAC-SHA256 webhook di Spring Boot tanpa gagal akibat body stream sudah dibaca?**
    - **Jawaban kunci:** Baca body sebagai `byte[]` sekali di controller (`@RequestBody byte[] rawBody`) lalu verifikasi `MessageDigest.isEqual(...)` sebelum mem-parsing JSON dengan `ObjectMapper`, atau bungkus request dengan `ContentCachingRequestWrapper` di filter.

---

## Bagian C — Level Senior / Staff (8 soal)

17. **Bagaimana Virtual Threads Java 25 (`spring.threads.virtual.enabled=true`) bekerja, dan apa yang masih harus dibatasi?**
    - **Jawaban kunci:** Virtual Threads dikelola JVM dan di-unmount dari carrier OS thread saat blocking I/O. Pada Java 24/25 (JEP 491), `synchronized` tidak lagi menyebabkan carrier thread ter-pin. Namun, konkurensi ke database atau API eksternal tetap harus dibatasi dengan `Semaphore` atau connection pool HikariCP agar downstream tidak kolaps.

18. **Kapan memilih Spring MVC + Virtual Threads vs Spring WebFlux (Reactive)?**
    - **Jawaban kunci:** Untuk mayoritas layanan bisnis/CRUD/perbankan yang memanggil JDBC/JPA, MVC + Virtual Threads jauh lebih sederhana di-debug (stack trace jelas) dengan throughput setara. Pilih WebFlux hanya jika butuh streaming backpressure non-blocking murni (mis. SSE/WebSocket fan-out masif atau API gateway proxy).

19. **Jelaskan perbedaan `Propagation.REQUIRED` vs `Propagation.REQUIRES_NEW` di `@Transactional`. Apa risikonya?**
    - **Jawaban kunci:** `REQUIRED` ikut transaksi yang ada; `REQUIRES_NEW` menangguhkan transaksi luar dan membuka koneksi database kedua secara paralel! Jika `HikariCP` pool hampir penuh, `REQUIRES_NEW` bisa menyebabkan connection pool deadlock diri sendiri.

20. **Bagaimana mendesain rekonsiliasi jutaan baris transaksi harian dengan Spring Batch?**
    - **Jawaban kunci:** Gunakan model chunk-oriented (`ItemReader` cursor/keyset pagination, `ItemProcessor`, `ItemWriter` batch insert), simpan checkpoint di metadata `JobRepository` untuk restartability, dan hindari offset pagination (`OFFSET` besar lambat di PostgreSQL).

21. **Bagaimana mendeteksi dan menganalisis memory leak atau thread pinning di JVM production?**
    - **Jawaban kunci:** Aktifkan Java Flight Recorder (JFR) dengan overhead <1% (`jdk.VirtualThreadPinned`, GC events, object allocation), analisis heap dump (`jcmd <pid> GC.heap_dump`) dengan Eclipse MAT untuk melihat Dominator Tree dan Retained Heap.

22. **Bagaimana memastikan ordered processing sekaligus idempotency saat mengonsumsi event dari Apache Kafka di Spring Kafka?**
    - **Jawaban kunci:** Partisi berdasarkan `accountId` / `entityId` untuk menjaga urutan per entity, matikan auto-commit, gunakan manual acknowledgment setelah penyimpanan bisnis + tabel `processed_events` berhasil dalam satu transaksi DB, serta sediakan Dead Letter Topic (DLT) untuk poison pill.

23. **Bagaimana mempercepat startup dan menekan RAM Spring Boot tanpa mengubah banyak kode?**
    - **Jawaban kunci:** Mulai dari CDS / AppCDS + Spring AOT (`-Dspring.aot.enabled=true`), atau kompilasi penuh ke GraalVM Native Image jika targetnya serverless/auto-scaling cepat (dengan catatan menguji reflection hints saat CI).

24. **Bagaimana merancang double-entry ledger di Spring Boot agar saldo tidak pernah korup meski ada retry jaringan?**
    - **Jawaban kunci:** Jadikan tabel `journal_entries` append-only (debit = kredit per transaksi), wajibkan `idempotency_key` unik, kunci akun sumber/tujuan secara deterministik (`ORDER BY id`), dan jangan pernah mengandalkan update saldo tanpa bukti entri jurnal.

---

## Bagian D — 2 Studi Kasus System Design Mini

1. **Kasus 1 (Core Banking Transfer & BI-FAST Timeout):** Rancang alur transfer antar-bank ketika gateway BI-FAST mengalami timeout 30 detik. Jelaskan state machine (`PENDING`, `SETTLED`, `REVERSED`), locking akun, outbox/scheduler status inquiry, dan idempotency.
2. **Kasus 2 (JVM Memory Spike saat Peak Payroll):** Sebanyak 100 ribu mutasi diproses bersamaan dan pod Kubernetes mengalami `OOMKilled`. Jelaskan cara Anda memakai `jcmd`/JFR, membatasi memory batching Hibernate (`hibernate.jdbc.batch_size` + `entityManager.clear()`), dan tuning `-XX:MaxRAMPercentage`.

> [!IMPORTANT]
> **Di production:** Pada sistem finansial JVM, 80% insiden skala terjadi bukan karena Java lambat, melainkan karena `OSIV=true`, `REQUIRES_NEW` yang mengunci dua koneksi HikariCP sekaligus, atau missing batch `clear()` di Hibernate.

> [!WARNING]
> **Jebakan:** Menggunakan `ThreadLocal` berat di dalam Virtual Threads atau lupa meng-import `@Transactional` dari `org.springframework.transaction.annotation.Transactional` (malah memakai `jakarta.transaction.Transactional` saat butuh `readOnly = true`).

---

← [Lampiran](README.md) · [Silabus](../SILABUS.md)
