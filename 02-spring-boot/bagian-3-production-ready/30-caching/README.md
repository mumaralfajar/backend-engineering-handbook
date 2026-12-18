# Modul 30 · Caching

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Level:** Menengah · **Estimasi:** ±5 jam
>
> **Prasyarat:** Modul 23–25 (ORM, performa, transaksi)

Di sistem perbankan inti **Bank Kenari (PT Bank Kenari Nusantara)**, tidak semua data memiliki kebutuhan konsistensi yang sama. Parameter produk tabungan seperti `TAB-KENARI` (suku bunga, biaya administrasi bulanan, dan limit transfer harian) serta kalender hari libur nasional dibaca ribuan kali per menit oleh layar teller, validasi transfer, dan perhitungan bunga, padahal nilainya hanya berubah sesekali oleh tim back office. Sebaliknya, saldo rekening nasabah, nominal hold transaksi, sisa limit harian yang sudah terpakai, dan jurnal akuntansi berubah setiap detik dan tidak boleh pernah basi satu milidetik pun.

Modul ini membahas cara merancang lapisan [cache](../../../05-lampiran/glosarium.md#cache) yang cepat sekaligus aman untuk domain perbankan. Anda akan menerapkan abstraksi Spring Cache (`@EnableCaching`, `@Cacheable`, `@CacheEvict`) dengan **Caffeine** sebagai cache in-process L1, membandingkan karakteristiknya dengan **Redis** sebagai cache terdistribusi L2, mencegah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) dengan [single-flight](../../../05-lampiran/glosarium.md#single-flight) coalescing, serta menegakkan batas keras bahwa data finansial live selalu melewati sumber utama dengan header HTTP `Cache-Control: no-store`.

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda dapat:

1. Menerapkan abstraksi Spring Cache (`@EnableCaching`, `@Cacheable`, `@CacheEvict`) dengan pola [cache-aside](../../../05-lampiran/glosarium.md#cache-aside) dan batas [TTL](../../../05-lampiran/glosarium.md#ttl) yang terukur secara deterministik menggunakan `Clock`.
2. Membedakan karakteristik, trade-off latensi, serialisasi, dan konsistensi antar-pod antara Caffeine (in-process L1) dan [Redis](../../../05-lampiran/glosarium.md#redis) (terdistribusi L2).
3. Mencegah [cache stampede](../../../05-lampiran/glosarium.md#cache-stampede) saat entri populer kedaluwarsa dengan mengaktifkan `sync = true` pada `@Cacheable` atau mekanisme [single-flight](../../../05-lampiran/glosarium.md#single-flight) berbasis `CompletableFuture`.
4. Mengimplementasikan [invalidasi cache](../../../05-lampiran/glosarium.md#cache-invalidation) segera saat data referensi diperbarui agar perubahan konfigurasi oleh back office langsung berlaku.
5. Menegakkan aturan pemisahan data caching perbankan inti: mengizinkan cache hanya untuk data referensi (`PRODUCT_PARAM`, `HOLIDAY_CALENDAR`) dan menolak cache pada saldo, hold, serta jurnal dengan header `Cache-Control: no-store`.

## Konsep

### Masalah yang diselesaikan

Bayangkan jam sibuk pembukaan cabang pagi hari di Bank Kenari. Setiap kali teller memproses setoran, penarikan, atau transfer antarrekening, aplikasi harus memeriksa aturan produk `TAB-KENARI`: apakah nominal masih di bawah `dailyLimit`, berapa biaya administrasinya, dan apakah hari ini termasuk hari kerja atau hari libur nasional. Jika setiap validasi menembak query `SELECT` ke PostgreSQL, puluhan ribu request per menit akan menghabiskan connection pool database hanya untuk membaca baris parameter yang nilainya sama persis dengan semenit lalu.

Masalah kedua muncul ketika kita memasang cache tanpa strategi yang matang. Pertama, jika entri `TAB-KENARI` baru saja habis masa berlakunya (expired) tepat ketika 500 request datang bersamaan, seluruh 500 request tersebut mengalami [cache miss](../../../05-lampiran/glosarium.md#cache-hit-miss) secara serentak dan menghantam database pada detik yang sama. Fenomena ini disebut **cache stampede** (sering juga disebut *thundering herd*). Kedua, apabila tim back office menaikkan `dailyLimit` dari Rp50.000.000 menjadi Rp90.000.000, cabang masih akan menolak transaksi di atas Rp50.000.000 sampai TTL berakhir jika cache tidak di-evict saat mutasi terjadi.

Masalah ketiga adalah godaan untuk meng-cache semua endpoint baca, termasuk endpoint pengecekan saldo rekening `GET /api/v1/accounts/{accountNumber}/balance`. Di domain perbankan, meng-cache saldo selama lima detik sekalipun dapat membuat teller atau aplikasi mitra melihat saldo lama setelah penarikan tunai berhasil, sehingga membuka celah overdraft atau penarikan ganda (*double-spending*).

> [!NOTE]
> **Catatan arsitektur lab offline vs production:** Proyek contoh di `kode/bank-caching/` memakai `ConcurrentHashMap` di memori (`sourceStore` dan `balances`) sebagai pengganti tabel PostgreSQL, serta `CaffeineCacheManager` sebagai cache L1 in-process agar seluruh pengujian berjalan cepat dan deterministik tanpa memerlukan container Docker, PostgreSQL, atau Redis. Di lingkungan production multi-instance, sumber utama adalah database relasional dan cache L2 memakai Redis (`RedisCacheManager`) agar invalidasi langsung terlihat oleh seluruh pod aplikasi.

### Pola cache-aside dan abstraksi Spring Cache

Pola caching yang paling umum di layanan backend adalah **cache-aside** (disebut juga *lazy loading cache*). Pada pola ini, kode aplikasi atau framework memeriksa cache terlebih dahulu sebelum menyentuh sumber data utama. Jika entri ditemukan dan belum kedaluwarsa (**cache hit**), nilai langsung dikembalikan tanpa menyentuh database. Jika tidak ditemukan (**cache miss**), aplikasi membaca dari database, menyimpan hasilnya ke cache dengan TTL tertentu, lalu mengembalikannya ke pemanggil.

```mermaid
flowchart LR
    REQ["GET /api/v1/products/TAB-KENARI"] --> HIT{"Ada di Cache & Belum TTL?"}
    HIT -->|"Cache Hit"| RET["Kembalikan Parameter Produk"]
    HIT -->|"Cache Miss"| SF["Single-Flight Coalescing"]
    SF --> DB["Baca Storage / DB Sekali"]
    DB --> PUT["Simpan ke Cache (TTL 5 Menit)"]
    PUT --> RET
```

Alternatif lain dari cache-aside adalah *write-through* (setiap penulisan selalu memperbarui database dan cache secara sinkron) dan *write-behind* (penulisan masuk ke cache dulu lalu disinkronkan ke database secara asinkron). Di sistem perbankan, *write-behind* hampir tidak pernah dipakai untuk data master maupun transaksi karena risiko kehilangan data jika node cache crash sebelum flush ke database. Cache-aside jauh lebih aman karena database tetap menjadi satu-satunya *source of truth*; cache hanya berfungsi sebagai akselerator baca yang bisa dikosongkan kapan saja tanpa kehilangan data.

Spring Framework menyediakan abstraksi deklaratif di atas berbagai penyedia cache melalui anotasi `@EnableCaching`, `@Cacheable`, `@CacheEvict`, dan `@CachePut`:

- **`@EnableCaching`**: Mengaktifkan mekanisme AOP proxy Spring untuk mencegat pemanggilan method beranotasi cache pada bean Spring.
- **`@Cacheable(cacheNames = "products", key = "#code", sync = true)`**: Menjalankan pola cache-aside. Sebelum tubuh method dijalankan, proxy memeriksa cache `"products"` dengan key nilai parameter `code`. Jika hit, tubuh method tidak dieksekusi sama sekali.
- **`@CacheEvict(cacheNames = "products", key = "#code")`**: Menghapus entri tertentu dari cache setelah method mutasi selesai dieksekusi dengan sukses. Ini memastikan pembacaan berikutnya memuat data terbaru dari sumber utama.
- **`@CachePut`**: Selalu mengeksekusi tubuh method lalu menimpa isi cache dengan nilai kembaliannya. Berguna jika Anda ingin memperbarui cache seketika saat update tanpa menunggu miss berikutnya, tetapi harus berhati-hati pada arsitektur multi-pod atau ketika method mutasi mengembalikan tipe DTO yang berbeda dari method baca.

Berikut implementasi nyata pada `KenariProductCacheService` di proyek `kode/bank-caching`:

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/KenariProductCacheService.java
    @Cacheable(cacheNames = "products", key = "#code", sync = true)
    public ProductParam getProduct(String code) {
        sourceLoadCount.incrementAndGet();
        ProductParam param = sourceStore.get(code);
        if (param == null) {
            throw new IllegalArgumentException("Produk tidak ditemukan: " + code);
        }
        return param;
    }

    @CacheEvict(cacheNames = "products", key = "#code")
    public ProductParam updateProduct(String code, long newDailyLimit) {
        ProductParam existing = sourceStore.get(code);
        String name = existing != null ? existing.name() : code;
        ProductParam updated = new ProductParam(code, name, newDailyLimit);
        sourceStore.put(code, updated);
        return updated;
    }
```

Karena Spring Cache bekerja melalui **AOP proxy**, pemanggil eksternal (misalnya `KenariCachingController`) memanggil proxy yang membungkus `KenariProductCacheService`, bukan instance target secara langsung. Konsekuensi pentingnya: jika sebuah method di dalam `KenariProductCacheService` memanggil `this.getProduct(code)` secara internal (*self-invocation*), pemanggilan tersebut melewati `this` secara langsung tanpa melalui proxy sehingga `@Cacheable` tidak akan aktif.

### Caffeine (L1 in-process) vs Redis (L2 terdistribusi)

Saat memilih backend untuk `CacheManager` di Spring Boot, dua kandidat utama yang paling sering digunakan di production adalah **Caffeine** dan **Redis**. Keduanya tidak saling menggantikan secara mutlak; keduanya menyelesaikan masalah pada lapisan yang berbeda.

| Aspek | Caffeine (L1 In-Process) | Redis (L2 Terdistribusi) |
|---|---|---|
| Lokasi penyimpanan | Memori heap JVM di tiap instance aplikasi | Server atau cluster Redis terpisah lewat jaringan |
| Latensi akses | Sub-mikrodetik hingga beberapa mikrodetik (tanpa I/O jaringan) | Sekitar 0,3–2 milidetik (melalui TCP/RESP dan serialisasi) |
| Serialisasi | Tidak perlu; menyimpan referensi objek Java (`ProductParam`) langsung | Wajib serialisasi (mis. Jackson JSON ke byte/string) |
| Konsistensi antar-pod | Lokal per JVM; `@CacheEvict` di pod A tidak menghapus cache di pod B | Terpusat; `@CacheEvict` di pod A langsung menghapus entri untuk semua pod |
| Kapasitas & GC | Terbatas oleh heap JVM; objek besar berpotensi membebani Garbage Collector | Terbatas oleh RAM server Redis; tidak membebani heap aplikasi Java |
| Kegunaan ideal | Data referensi kecil, jarang berubah, atau sangat panas (hot keys) | Cache bersama antar-instance, session, rate limiting, data berukuran besar |

Mengapa proyek `kode/bank-caching` memilih Caffeine? Untuk data referensi kecil seperti parameter produk (jumlahnya puluhan hingga ratusan baris, bukan jutaan), Caffeine memberikan latensi terendah tanpa ketergantungan jaringan tambahan. Bahkan jika Anda memiliki tiga pod Spring Boot, masing-masing pod cukup menyimpan salinan kecil `products` dengan batas ukuran maksimum (`maximumSize(1_000)`) dan TTL pendek (5 menit).

Namun, Anda harus jujur terhadap kelemahan Caffeine di arsitektur terdistribusi: ketika `BACKOFFICE` mengirim request `PUT /api/v1/products/TAB-KENARI` yang kebetulan ditangani oleh Pod A, hanya cache Caffeine di Pod A yang ter-evict. Pod B dan Pod C masih menyimpan nilai `dailyLimit` lama hingga TTL 5 menitnya habis. Jika kebijakan bisnis menuntut perubahan tarif atau limit berlaku seketika di seluruh node (kurang dari 1 detik), Anda memiliki dua pilihan:

1. **Pindah ke `RedisCacheManager`** (`spring-boot-starter-data-redis`) sebagai cache L2 tunggal sehingga setiap `PUT` langsung menghapus key di Redis dan langsung dirasakan Pod A, B, maupun C.
2. **Kombinasi L1 + L2 (Two-Tier) dengan Pub/Sub invalidation**: Pod membaca dari Caffeine terlebih dahulu, jatuh ke Redis jika miss, dan saat mutasi terjadi, Pod A mengirim pesan invalidasi ke Redis Pub/Sub atau Kafka agar Pod B dan C ikut memanggil `cache.evict(key)`.

Di dalam `CacheConfig.java`, Caffeine dikonfigurasi secara eksplisit agar perilaku [eviction](../../../05-lampiran/glosarium.md#eviction) dan kedaluwarsa terkendali:

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/CacheConfig.java
    @Bean
    public CacheManager cacheManager(ClockHolder clockHolder) {
        CaffeineCacheManager manager = new CaffeineCacheManager("products");
        manager.setCaffeine(
                Caffeine.newBuilder()
                        .maximumSize(1_000)
                        .expireAfterWrite(Duration.ofMinutes(5))
                        .ticker(() -> {
                            Instant now = clockHolder.now();
                            return now.getEpochSecond() * 1_000_000_000L + now.getNano();
                        })
                        .recordStats()
        );
        return manager;
    }
```

Perhatikan empat konfigurasi penting pada builder Caffeine di atas:

- **`maximumSize(1_000)`**: Membatasi jumlah entri maksimum di cache `"products"` memakai algoritma *Window TinyLFU* milik Caffeine. Tanpa batas ukuran, key acak atau serangan *cache flooding* (mengirim ribuan kode produk palsu) dapat memenuhi heap JVM dan memicu `OutOfMemoryError`.
- **`expireAfterWrite(Duration.ofMinutes(5))`**: Setiap entri otomatis kedaluwarsa 5 menit setelah ditulis atau diperbarui. Untuk data referensi perbankan, `expireAfterWrite` jauh lebih aman daripada `expireAfterAccess` karena entri yang terus-menerus dibaca tidak akan pernah kedaluwarsa jika memakai `expireAfterAccess`.
- **`ticker(...)`**: Secara default Caffeine membaca `System.nanoTime()`. Dengan menyuntikkan `ticker` yang membaca `ClockHolder`, unit test maupun integration test dapat memajukan waktu secara deterministik (+301 detik) tanpa `Thread.sleep(300_000)`.
- **`recordStats()`**: Mengaktifkan pencatatan statistik internal Caffeine (`hitCount`, `missCount`, `evictionCount`, `loadSuccessCount`) sehingga metrik efektivitas cache dapat dipantau.

### Pencegahan cache stampede dengan single-flight coalescing

Ketika entri `TAB-KENARI` baru saja kedaluwarsa pada detik ke-301 dan 8 atau 1.000 request masuk secara bersamaan, perilaku default `@Cacheable` (dengan `sync = false`) akan mengizinkan seluruh thread tersebut melihat cache miss, lalu semuanya memanggil `getProduct("TAB-KENARI")` ke database secara paralel. Pada sistem bertrafik tinggi, gelombang query mendadak ini bisa melumpuhkan CPU database dan membuat antrean koneksi penuh.

**Single-flight coalescing** menyelesaikan masalah ini dengan menggabungkan seluruh permintaan konkuren untuk key yang sama menjadi **satu kali eksekusi loader**. Thread pertama yang mendapati miss mengambil lock per-key (atau mendaftarkan `CompletableFuture` yang belum selesai ke peta `inFlight`), sementara thread lain yang meminta key yang sama menunggu hasil eksekusi pertama tersebut lalu menerima nilai yang sama persis.

```mermaid
sequenceDiagram
    participant T1 as Thread 1 (Request A)
    participant T2 as Thread 2 (Request B)
    participant C as Caffeine Cache (sync=true)
    participant DB as Source Store / DB

    par Request bersamaan saat cache miss
        T1->>C: get("TAB-KENARI")
        T2->>C: get("TAB-KENARI")
    end
    C->>DB: Panggil loader 1x (Thread 1)
    Note over T2,C: Thread 2 menunggu hasil Thread 1
    DB-->>C: Kembalikan ProductParam
    C-->>T1: ProductParam (dari loader)
    C-->>T2: ProductParam (dari cache yang baru terisi)
```

Di Spring Cache + Caffeine, Anda cukup menambahkan atribut `sync = true` pada `@Cacheable`:

```java
@Cacheable(cacheNames = "products", key = "#code", sync = true)
```

Di balik layar, `CaffeineCache` menerjemahkan `sync = true` menjadi pemanggilan `nativeCache.get(key, k -> callable.call())` yang menggunakan mekanisme *concurrent hash map compute* per-key milik Caffeine. Artinya, key yang berbeda (`TAB-KENARI` dan `TAB-PRIORITAS`) tetap dimuat secara paralel tanpa saling mengunci, sedangkan key yang sama dijamin hanya memanggil `sourceStore` satu kali.

Ada dua batasan teknis dari `@Cacheable(..., sync = true)` di Spring Framework yang perlu Anda pahami sebelum memakainya:

1. **Tidak mendukung `unless`**: Karena nilai harus langsung dikunci dan dimasukkan ke cache oleh satu pemenang, Spring melarang atribut `unless` saat `sync = true` aktif.
2. **Hanya untuk satu `cacheNames`**: Anda tidak bisa menggabungkan `sync = true` dengan beberapa nama cache sekaligus dalam satu anotasi.
3. **Skop per-JVM pada Caffeine**: `sync = true` di Caffeine hanya mengoalesce thread dalam satu JVM. Jika 10 pod mengalami miss bersamaan terhadap Redis, Anda memerlukan mekanisme *distributed single-flight* atau *probabilistic early expiration* apabila beban ke database masih terlalu tinggi.

Untuk memahami cara kerja internal pola ini tanpa keajaiban anotasi, folder `solusi/latihan-3/SingleFlightLoader.java` mendemonstrasikan implementasi manual memakai `ConcurrentHashMap<String, CompletableFuture<String>>` dan `putIfAbsent`.

### Invalidasi cache, TTL, dan batas keras di core banking

Mengatur TTL 5 menit saja bukan strategi invalidasi yang lengkap. Jika `BACKOFFICE` menaikkan `dailyLimit` produk `TAB-KENARI` pukul 09:00 WIB, menunggu hingga 09:05 WIB berarti selama 5 menit tersebut ada transaksi nasabah yang diproses dengan aturan limit lama. Karena itu, setiap endpoint mutasi parameter produk (`PUT /api/v1/products/{code}`) **wajib** memicu `@CacheEvict(cacheNames = "products", key = "#code")`. Mengapa `@CacheEvict` lebih sering dipilih daripada `@CachePut`? Karena `evict` (hapus) jauh lebih sederhana dan tahan terhadap *race condition* ringan: ia hanya membuang entri lama dan membiarkan pembaca berikutnya memuat status terkini yang sudah ter-commit.

Di atas mekanisme teknis tersebut, perbankan inti menetapkan **batas keras klasifikasi domain** mengenai apa yang boleh dan tidak boleh di-cache:

| Kategori Data | Contoh di Bank Kenari | Boleh Di-Cache? | Kebijakan Teknis |
|---|---|---|---|
| Data referensi produk | Parameter `TAB-KENARI` (suku bunga, biaya admin, limit default) | **Ya** | Caffeine/Redis TTL 5 menit + `@CacheEvict` saat `PUT` + `sync = true` |
| Kalender operasional | Daftar hari libur nasional / tanggal cut-off | **Ya** | TTL lebih panjang (mis. 15–60 menit) + `@CacheEvict` saat pembaruan kalender |
| Saldo rekening | Saldo buku & saldo tersedia rekening `9010000017` | **Tidak (Haram)** | Selalu baca live dari ledger + header `Cache-Control: no-store` |
| Hold & limit terpakai | Nominal dana ditahan, akumulasi transfer harian nasabah | **Tidak (Haram)** | Selalu baca transaksi/lock live dari DB |
| Jurnal akuntansi | Entri debit/kredit double-entry & General Ledger | **Tidak (Haram)** | Append-only di database, tidak pernah disajikan dari cache |

Mengapa saldo tetap harus mengirim header `Cache-Control: no-store` meskipun kita tidak memasang `@Cacheable` di service Java? Karena di dunia nyata, request HTTP melewati banyak perantara di luar aplikasi Spring Boot: reverse proxy (Nginx/Envoy), API Gateway, CDN, hingga HTTP client atau browser di sisi teller. Tanpa `Cache-Control: no-store`, perantara atau browser bisa menyimpan respons JSON saldo secara diam-diam.

Di `KenariCachingController.java`, endpoint saldo memaksa header tersebut secara eksplisit melalui `ResponseEntity`:

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/KenariCachingController.java
    @GetMapping("/accounts/{accountNumber}/balance")
    public ResponseEntity<Map<String, Object>> getBalance(@PathVariable String accountNumber) {
        long balance = liveBalance.getLiveBalance(accountNumber);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("accountNumber", accountNumber, "balance", balance));
    }
```

## Praktik

Pada bagian praktik ini, kita akan menelusuri proyek `bank-caching` di folder `kode/bank-caching/` baris demi baris, memahami bagaimana komponen saling terhubung, lalu menjalankan seluruh test suite untuk memverifikasi perilaku cache hit/miss, TTL deterministik, single-flight, invalidasi, dan header `no-store`.

### Langkah 1 · Menyiapkan dependency dan entrypoint

Buka `kode/bank-caching/pom.xml`. Proyek ini menggunakan Spring Boot `4.2.0` dengan Java `25` dan menambahkan dua dependency inti untuk caching: `spring-boot-starter-cache` (yang menyediakan abstraksi `@EnableCaching`, `@Cacheable`, `@CacheEvict`, dan `CacheManager`) serta `com.github.ben-manes.caffeine:caffeine` sebagai implementasi L1 cache.

```xml
<!-- File: kode/bank-caching/pom.xml -->
        <dependency>
            <groupId>org.springframework.boot</groupId>
            <artifactId>spring-boot-starter-cache</artifactId>
        </dependency>
        <dependency>
            <groupId>com.github.ben-manes.caffeine</groupId>
            <artifactId>caffeine</artifactId>
        </dependency>
```

Entrypoint aplikasi berada di `BankCachingApplication.java` yang standar menggunakan `@SpringBootApplication`.

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/BankCachingApplication.java
package com.example.belajar.caching;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class BankCachingApplication {
    public static void main(String[] args) {
        SpringApplication.run(BankCachingApplication.class, args);
    }
}
```

### Langkah 2 · Mengonfigurasi CaffeineCacheManager dan ClockHolder

Selanjutnya, lihat `CacheConfig.java`. Anotasi `@EnableCaching` diletakkan di kelas `@Configuration` ini agar Spring mendeteksi dan membungkus bean yang memakai `@Cacheable`/`@CacheEvict` dengan proxy caching.

Kelas dalam `ClockHolder` membungkus `AtomicReference<Clock>` yang secara default menggunakan `Clock.systemUTC()`. Saat test berjalan, `ClockHolder` memungkinkan test mengganti waktu saat ini dengan `Clock.fixed(...)` tanpa me-restart context Spring. Nilai nanodetik dari `clockHolder.now()` kemudian disuplai ke `.ticker(...)` milik Caffeine.

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/CacheConfig.java
package com.example.belajar.caching;

import com.github.benmanes.caffeine.cache.Caffeine;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.caffeine.CaffeineCacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;

@Configuration
@EnableCaching
public class CacheConfig {

    public static final class ClockHolder {
        private final AtomicReference<Clock> clock = new AtomicReference<>(Clock.systemUTC());

        public Instant now() {
            return Instant.now(clock.get());
        }

        public void setClock(Clock nextClock) {
            clock.set(nextClock);
        }

        public void reset() {
            clock.set(Clock.systemUTC());
        }
    }

    @Bean
    public ClockHolder cacheClockHolder() {
        return new ClockHolder();
    }

    @Bean
    public CacheManager cacheManager(ClockHolder clockHolder) {
        CaffeineCacheManager manager = new CaffeineCacheManager("products");
        manager.setCaffeine(
                Caffeine.newBuilder()
                        .maximumSize(1_000)
                        .expireAfterWrite(Duration.ofMinutes(5))
                        .ticker(() -> {
                            Instant now = clockHolder.now();
                            return now.getEpochSecond() * 1_000_000_000L + now.getNano();
                        })
                        .recordStats()
        );
        return manager;
    }
}
```

Perhatikan bahwa `new CaffeineCacheManager("products")` langsung mendaftarkan nama cache `"products"` sejak startup. Menginisialisasi nama cache secara eksplisit membantu mencegah kesalahan pengetikan nama cache saat runtime.

### Langkah 3 · Mengimplementasikan layanan cache produk dan metrik

Buka `KenariProductCacheService.java`. Kelas ini bertindak sebagai layanan domain untuk membaca dan memperbarui parameter produk `TAB-KENARI`.

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/KenariProductCacheService.java
package com.example.belajar.caching;

import com.github.benmanes.caffeine.cache.stats.CacheStats;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.cache.caffeine.CaffeineCache;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

@Service
public class KenariProductCacheService {
    public record ProductParam(String code, String name, long dailyLimit) {}

    private final CacheManager cacheManager;
    private final CacheConfig.ClockHolder clockHolder;
    private final Map<String, ProductParam> sourceStore = new ConcurrentHashMap<>(Map.of(
            "TAB-KENARI", new ProductParam("TAB-KENARI", "Tabungan Kenari", 50_000_000L)
    ));
    private final AtomicInteger sourceLoadCount = new AtomicInteger();
    private final AtomicLong hitBaseline = new AtomicLong();
    private final AtomicLong missBaseline = new AtomicLong();

    public KenariProductCacheService(CacheManager cacheManager, CacheConfig.ClockHolder clockHolder) {
        this.cacheManager = cacheManager;
        this.clockHolder = clockHolder;
    }

    @Cacheable(cacheNames = "products", key = "#code", sync = true)
    public ProductParam getProduct(String code) {
        sourceLoadCount.incrementAndGet();
        ProductParam param = sourceStore.get(code);
        if (param == null) {
            throw new IllegalArgumentException("Produk tidak ditemukan: " + code);
        }
        return param;
    }

    @CacheEvict(cacheNames = "products", key = "#code")
    public ProductParam updateProduct(String code, long newDailyLimit) {
        ProductParam existing = sourceStore.get(code);
        String name = existing != null ? existing.name() : code;
        ProductParam updated = new ProductParam(code, name, newDailyLimit);
        sourceStore.put(code, updated);
        return updated;
    }
    // ... helper metrik & resetForTest()
```

Ada dua detail penting di sini:

1. `ProductParam` didefinisikan sebagai Java `record` yang immutable (`code`, `name`, `dailyLimit`). Immutability sangat krusial pada cache in-process (Caffeine): karena semua pemanggil menerima referensi objek yang sama dari heap, objek tersebut tidak boleh bisa dimutasi oleh satu thread dan merusak data thread lain.
2. Statistik Caffeine (`CacheStats`) bersifat kumulatif sepanjang hidup instance cache (tidak ikut ter-reset saat `cache.clear()` dipanggil). Karena itu `resetForTest()` mencatat `hitBaseline` dan `missBaseline` sebelum setiap skenario test, sehingga `getHitCount()` dan `getMissCount()` selalu mengukur delta yang akurat untuk test yang sedang berjalan.

### Langkah 4 · Menjaga jalur saldo live dan header `no-store`

Sekarang perhatikan `KenariLiveBalanceService.java` dan `KenariCachingController.java`. Layanan saldo sengaja dipisah dari layanan cache produk dan **tidak memiliki anotasi `@Cacheable` sama sekali**.

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/KenariLiveBalanceService.java
package com.example.belajar.caching;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@Service
public class KenariLiveBalanceService {
    private final Map<String, Long> balances = new ConcurrentHashMap<>(Map.of(
            "9010000017", 10_000_000L,
            "9020000015", 25_000_000L
    ));

    public long getLiveBalance(String accountNumber) {
        Long balance = balances.get(accountNumber);
        if (balance == null) {
            throw new IllegalArgumentException("Rekening tidak ditemukan: " + accountNumber);
        }
        return balance;
    }

    public void setBalanceForTest(String accountNumber, long newBalance) {
        balances.put(accountNumber, newBalance);
    }
}
```

Di controller, endpoint `PUT /api/v1/products/{code}` juga memvalidasi `@Positive` pada `dailyLimit` melalui `spring-boot-starter-validation` agar nilai negatif atau nol langsung ditolak dengan `400 Bad Request` sebelum sempat menyentuh `sourceStore` maupun cache. Sementara itu, endpoint `GET /api/v1/accounts/{accountNumber}/balance` mengembalikan `ResponseEntity` dengan `.cacheControl(CacheControl.noStore())`.

```java
// File: kode/bank-caching/src/main/java/com/example/belajar/caching/KenariCachingController.java
package com.example.belajar.caching;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Positive;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1")
public class KenariCachingController {
    private final KenariProductCacheService productCache;
    private final KenariLiveBalanceService liveBalance;

    public KenariCachingController(
            KenariProductCacheService productCache,
            KenariLiveBalanceService liveBalance
    ) {
        this.productCache = productCache;
        this.liveBalance = liveBalance;
    }

    public record UpdateProductRequest(@Positive long dailyLimit) {}

    @GetMapping("/products/{code}")
    public KenariProductCacheService.ProductParam getProduct(@PathVariable String code) {
        return productCache.getProduct(code);
    }

    @PutMapping("/products/{code}")
    public KenariProductCacheService.ProductParam updateProduct(
            @PathVariable String code,
            @RequestBody @Valid UpdateProductRequest body
    ) {
        return productCache.updateProduct(code, body.dailyLimit());
    }

    @GetMapping("/accounts/{accountNumber}/balance")
    public ResponseEntity<Map<String, Object>> getBalance(@PathVariable String accountNumber) {
        long balance = liveBalance.getLiveBalance(accountNumber);
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(Map.of("accountNumber", accountNumber, "balance", balance));
    }
}
```

### Langkah 5 · Menguji hit/miss, TTL deterministik, single-flight, dan `no-store`

Kelas test `BankCachingApplicationTests.java` menguji empat skenario kunci menggunakan `@SpringBootTest` dan `MockMvc`:

1. **`cacheHitMissDanTtlBerjalanDeterministik`**: Memanggil `GET /api/v1/products/TAB-KENARI` dua kali pada `t0` untuk membuktikan `missCount == 1`, `hitCount == 1`, dan `sourceLoadCount == 1`. Kemudian memajukan `Clock` ke `t0 + 301 detik` (melewati TTL 5 menit = 300 detik) dan memanggil ulang endpoint untuk memastikan `missCount == 2` dan `sourceLoadCount == 2`.
2. **`updateProdukMengEvictCacheDanSingleFlightMencegahStampede`**: Meluncurkan 8 pemanggilan `CompletableFuture` secara bersamaan pada cache kosong dan memverifikasi `sourceLoadCount == 1` (single-flight berhasil). Lalu mengirim `PUT /api/v1/products/TAB-KENARI` dengan `dailyLimit = 90_000_000` dan memastikan `GET` berikutnya langsung mengembalikan `90_000_000`.
3. **`saldoSelaluLiveDenganHeaderNoStore`**: Memastikan endpoint saldo rekening `9010000017` selalu mengembalikan header `Cache-Control: no-store` dan langsung mencerminkan perubahan saldo dari `10_000_000` ke `12_500_000`.
4. **`cacheManagerMemakaiCaffeineDanValidasiLimitNegatifDitolak`**: Memastikan bean `CacheManager` yang aktif adalah `CaffeineCacheManager` dan payload `{"dailyLimit":-1}` ditolak dengan HTTP `400 Bad Request`.

### Menjalankan dan menguji

Jalankan test suite dari PowerShell menggunakan Maven Wrapper di folder `kode/bank-caching/`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\30-caching\kode\bank-caching
.\mvnw.cmd test
```

Atau jalankan skrip verifikasi otomatis dari folder `kode/`:

```powershell
cd 02-spring-boot\bagian-3-production-ready\30-caching\kode
pwsh -NoProfile -File .\uji.ps1
```

Hasil yang diharapkan:

```text
 :: Spring Boot ::                (v4.2.0)
...
2026-12-18T06:56:58.131+07:00  INFO ... : Started BankCachingApplicationTests in 3.633 seconds
...
LULUS bank-caching
```

## Konvensi & best practice production

1. **Selalu tetapkan TTL eksplisit dan batas kapasitas (`maximumSize`)**: Jangan pernah membuat cache tanpa batas waktu (*unbounded TTL*) untuk data yang dapat berubah, maupun tanpa batas ukuran (`maximumSize` di Caffeine atau `maxmemory` + eviction policy di Redis). Cache tanpa batas ukuran adalah kebocoran memori terselubung.
2. **Gunakan DTO immutable (`record`) sebagai nilai cache**: Baik di Caffeine (berbagi referensi objek di heap) maupun Redis (diserialisasi ke JSON), menyimpan entity JPA secara langsung ke cache adalah praktik buruk karena entity JPA terikat pada sesi Hibernate, memiliki proxy lazy-loading, dan rentan gagal deserialisasi.
3. **Evict cache hanya setelah transaksi database commit**: Jika Anda memperbarui database dan menghapus cache di dalam satu method `@Transactional` sebelum transaksi commit, thread lain yang masuk di jeda antara `@CacheEvict` dan `COMMIT` bisa membaca data lama dari database lalu menyimpannya kembali ke cache. Gunakan `@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)` untuk memicu invalidasi setelah data benar-benar tersimpan permanen.
4. **Beri prefix versi skema dan tenant pada key Redis**: Saat melakukan *rolling deployment* di Kubernetes, pod versi lama dan pod versi baru berbagi Redis yang sama. Menambahkan versi skema pada nama cache atau key (misalnya `v2:products:TAB-KENARI`) mencegah `SerializationException` saat struktur field `ProductParam` berubah.
5. **Pantau rasio hit/miss lewat metrik observability**: Di Spring Boot Actuator + Micrometer, `recordStats()` pada Caffeine otomatis mengekspor metrik `cache.gets` (dengan tag `result=hit` dan `result=miss`) serta `cache.evictions`. Hit rate yang tiba-tiba anjlok dari 98% ke 20% biasanya menandakan TTL terlalu singkat, `maximumSize` kekecilan sehingga terjadi *eviction thrashing*, atau bug pada pembuatan key cache.

> [!IMPORTANT]
> **Di production:** Aktifkan `spring-boot-starter-cache` dengan Caffeine untuk L1 atau `RedisCacheManager` (`spring-boot-starter-data-redis`) ber-TTL eksplisit untuk L2 terdistribusi, gunakan serializer JSON (Jackson) yang aman untuk Java `record` di Redis, dan pastikan setiap mutasi data referensi memicu `@CacheEvict` setelah transaksi database commit.

## Kesalahan umum (anti-pattern)

### 1. Memasang `@Cacheable` pada pembacaan saldo atau hold rekening

```java
// Contoh salah: meng-cache saldo rekening nasabah
@Cacheable(cacheNames = "balances", key = "#accountNumber")
public long getLiveBalance(String accountNumber) {
    return balanceRepository.findBalance(accountNumber);
}
```

Akibatnya: Setelah transaksi debit atau penarikan tunai di ATM berhasil, pengecekan saldo di teller atau channel lain masih melihat saldo sebelum penarikan hingga TTL habis. Hal ini memicu inkonsistensi operasional, penolakan transaksi yang tidak semestinya, atau risiko *double-spending* jika validasi memakai nilai yang sama.

```java
// Contoh benar: baca langsung dari ledger dan pasang Cache-Control: no-store
@GetMapping("/accounts/{accountNumber}/balance")
public ResponseEntity<Map<String, Object>> getBalance(@PathVariable String accountNumber) {
    long balance = liveBalance.getLiveBalance(accountNumber);
    return ResponseEntity.ok()
            .cacheControl(CacheControl.noStore())
            .body(Map.of("accountNumber", accountNumber, "balance", balance));
}
```

### 2. Self-invocation pada method `@Cacheable` atau `@CacheEvict`

```java
// Contoh salah: memanggil method @Cacheable lewat `this` di kelas yang sama
@Service
public class ProductRuleService {
    public boolean isOverLimit(String productCode, long amount) {
        ProductParam param = this.getProduct(productCode); // Melewati Spring AOP proxy!
        return amount > param.dailyLimit();
    }

    @Cacheable(cacheNames = "products", key = "#code", sync = true)
    public ProductParam getProduct(String code) {
        return sourceStore.get(code);
    }
}
```

Akibatnya: Pemanggilan `this.getProduct(productCode)` mengeksekusi method target secara langsung tanpa melewati proxy Spring AOP. Anotasi `@Cacheable` diabaikan sepenuhnya, dan setiap panggilan `isOverLimit` tetap menembak database tanpa pernah menyentuh Caffeine maupun Redis.

```java
// Contoh benar: pisahkan ke bean layanan cache tersendiri
@Service
public class ProductRuleService {
    private final KenariProductCacheService productCache;

    public ProductRuleService(KenariProductCacheService productCache) {
        this.productCache = productCache;
    }

    public boolean isOverLimit(String productCode, long amount) {
        ProductParam param = productCache.getProduct(productCode); // Melewati proxy Spring
        return amount > param.dailyLimit();
    }
}
```

### 3. Meng-evict cache sebelum transaksi database commit

```java
// Contoh salah: @CacheEvict default (beforeInvocation = false) di dalam @Transactional yang sama
@Transactional
@CacheEvict(cacheNames = "products", key = "#code")
public void updateDailyLimit(String code, long newLimit) {
    productRepository.updateDailyLimit(code, newLimit);
    // Jika terjadi jeda di sini sebelum transaksi commit, thread lain bisa
    // membaca nilai lama dari DB dan mengisinya kembali ke cache.
}
```

Akibatnya: Secara default, `@CacheEvict` berjalan tepat setelah method selesai, yang dalam skenario tertentu masih berdekatan dengan proses commit transaksi atau bila `beforeInvocation = true` dipasang justru menghapus cache sebelum query `UPDATE` berjalan. Pembaca konkuren yang mengalami miss di antara eviction dan commit akan memuat ulang data lama ke cache dan menahannya hingga TTL habis.

```java
// Contoh benar: evict cache melalui event listener setelah transaksi commit
@Transactional
public void updateDailyLimit(String code, long newLimit) {
    productRepository.updateDailyLimit(code, newLimit);
    eventPublisher.publishEvent(new ProductUpdatedEvent(code));
}

@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
public void onProductUpdated(ProductUpdatedEvent event) {
    Cache cache = cacheManager.getCache("products");
    if (cache != null) {
        cache.evict(event.code());
    }
}
```

### 4. Membiarkan `@Cacheable` tanpa `sync = true` pada key populer

```java
// Contoh salah: tidak mengaktifkan single-flight pada data referensi yang panas
@Cacheable(cacheNames = "products", key = "#code")
public ProductParam getProduct(String code) {
    return slowDatabaseLookup(code);
}
```

Akibatnya: Ketika TTL entri `TAB-KENARI` berakhir pada jam sibuk, ratusan request konkuren langsung menembus cache dan mengeksekusi `slowDatabaseLookup` secara bersamaan (*cache stampede*), memicu lonjakan beban CPU dan habisnya koneksi database.

```java
// Contoh benar: aktifkan sync = true agar Caffeine melakukan single-flight coalescing
@Cacheable(cacheNames = "products", key = "#code", sync = true)
public ProductParam getProduct(String code) {
    return slowDatabaseLookup(code);
}
```

> [!WARNING]
> **Jebakan:** Memasang `@Cacheable` pada method `getAccountBalance()` atau melewatkan `Cache-Control: no-store` pada endpoint saldo membuat nasabah atau teller tetap melihat saldo lama setelah transfer keluar atau penarikan tunai, sehingga membuka peluang overdraft dan kebingungan operasional cabang.

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setiap transaksi pembukaan rekening, setoran, penarikan, hingga transfer antarbank via simulator BI-FAST dan QRIS membutuhkan pembacaan parameter produk `TAB-KENARI` serta pengecekan apakah tanggal transaksi jatuh pada hari libur operasional. Di cabang Jakarta, Makassar, dan Jayapura, pembacaan parameter referensi ini mencapai ribuan kali per menit, sementara tim `BACKOFFICE` hanya mengubah batas limit harian atau biaya admin beberapa kali dalam sebulan.

Dengan menempatkan parameter produk pada cache TTL 5 menit yang dilindungi `sync = true`, beban baca ke database transaksi turun drastis tanpa mengganggu proses pembukuan. Ketika `BACKOFFICE` mengajukan perubahan limit harian dan disetujui oleh `SUPERVISOR` melalui alur maker-checker, handler approval memicu `@CacheEvict` (atau pesan invalidasi ke Redis di cluster multi-pod) sehingga seluruh cabang langsung memberlakukan limit baru. Sebaliknya, setiap pengecekan saldo rekening `9010000017`—baik dari layar teller, aplikasi mitra SNAP, maupun simulator ATM ISO 8583—selalu melewati `KenariLiveBalanceService` secara langsung tanpa cache dan mengembalikan header `Cache-Control: no-store`.

## Latihan

Seluruh latihan di bawah ini memiliki solusi mandiri di folder `solusi/latihan-1/` hingga `solusi/latihan-4/` yang dapat dijalankan langsung dengan `java -ea <NamaFile>.java`.

1. **[Dasar] Cache TTL berbasis `Clock` (`solusi/latihan-1/ProductTtlCache.java`):** Implementasikan kelas `ProductTtlCache` dengan penyimpanan `Map<String, Entry>`, TTL 5 menit (`Duration.ofMinutes(5)`), dan `Clock` yang dapat disuntikkan lewat constructor agar kedaluwarsa entri dapat diuji tanpa `Thread.sleep`.
   - *Kriteria selesai:* Menjalankan `java -ea ProductTtlCache.java` di `solusi/latihan-1/` mencetak `LULUS ProductTtlCache`, di mana entri yang disimpan pada `t0` masih terbaca sebelum 5 menit dan mengembalikan `null` saat `Clock` dimajukan 301 detik.
2. **[Dasar] Penjaga invalidasi cache (`solusi/latihan-2/CacheEvictionGuard.java`):** Bangun `CacheEvictionGuard` dengan pola cache-aside (`computeIfAbsent`) dan method `updateLimit(String code, long newLimit)` yang memperbarui `source` sekaligus menghapus entri cache seketika.
   - *Kriteria selesai:* Menjalankan `java -ea CacheEvictionGuard.java` di `solusi/latihan-2/` mencetak `LULUS CacheEvictionGuard`, di mana pemanggilan `getLimit("TAB-KENARI")` setelah `updateLimit` langsung mengembalikan `80_000_000L`.
3. **[Menengah] Loader single-flight (`solusi/latihan-3/SingleFlightLoader.java`):** Buat `SingleFlightLoader` menggunakan `ConcurrentHashMap<String, CompletableFuture<String>>` dan `putIfAbsent` agar beberapa thread yang meminta key yang sama secara bersamaan hanya mengeksekusi `Supplier<String> loader` satu kali dan membersihkan map `inFlight` di blok `finally`.
   - *Kriteria selesai:* Menjalankan `java -ea SingleFlightLoader.java` di `solusi/latihan-3/` mencetak `LULUS SingleFlightLoader` dengan `calls.get() == 1` untuk 6 task paralel.
4. **[Tantangan] Pengklasifikasi kebijakan cache perbankan (`solusi/latihan-4/CachePolicyClassifier.java`):** Implementasikan `CachePolicyClassifier.isCacheAllowed(String domainType)` dengan pendekatan *allowlist* yang hanya mengizinkan domain referensi (`PRODUCT_PARAM`, `HOLIDAY_CALENDAR`) dan menolak `ACCOUNT_BALANCE`, `ACCOUNT_HOLD`, serta `JOURNAL_ENTRY`.
   - *Kriteria selesai:* Menjalankan `java -ea CachePolicyClassifier.java` di `solusi/latihan-4/` mencetak `LULUS CachePolicyClassifier` dan seluruh assertion allowlist/denylist lulus.

## Ringkasan

- **Cache-aside + TTL + invalidasi** mempercepat pembacaan data referensi (`TAB-KENARI`, kalender libur) tanpa mengorbankan konsistensi jangka panjang.
- **Caffeine (L1)** unggul untuk latensi mikrodetik dan data referensi kecil per JVM, sedangkan **Redis (L2)** dibutuhkan ketika konsistensi invalidasi seketika harus dibagikan antar-pod di cluster.
- **Single-flight coalescing (`sync = true` di `@Cacheable`)** melindungi sumber data dari *cache stampede* ketika banyak request datang bersamaan saat entri populer kedaluwarsa.
- **Selalu batasi ukuran dan waktu hidup cache** (`maximumSize` dan `expireAfterWrite`), gunakan objek immutable (`record`), dan picu invalidasi setelah transaksi database commit.
- **Larangan keras caching finansial**: saldo rekening, hold dana, limit harian terpakai, dan jurnal akuntansi wajib selalu dibaca live dengan header `Cache-Control: no-store`.

## Referensi resmi

- [Spring Framework Reference: Cache Abstraction](https://docs.spring.io/spring-framework/reference/integration/cache.html)
- [Spring Boot Reference: Caching](https://docs.spring.io/spring-boot/reference/io/caching.html)
- [Caffeine Cache Wiki (Eviction, Expiration, & Statistics)](https://github.com/ben-manes/caffeine/wiki)
- [Spring Data Redis Reference: Redis Cache](https://docs.spring.io/spring-data/redis/reference/redis/redis-cache.html)
- [MDN Web Docs: Cache-Control (`no-store`)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control)

## Checkpoint capstone

Terapkan modul ini ke [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md):

- [ ] Parameter produk (`TAB-KENARI`) dan kalender hari libur di-cache menggunakan Caffeine dengan `expireAfterWrite` 5 menit, `maximumSize` eksplisit, dan `sync = true` untuk mencegah stampede.
- [ ] Endpoint atau service pembaruan parameter produk oleh `BACKOFFICE` mengeksekusi `@CacheEvict` (setelah transaksi commit) sehingga perubahan limit langsung berlaku.
- [ ] Seluruh pembacaan saldo rekening, nominal hold, dan jurnal pembukuan melewati jalur live tanpa `@Cacheable`, dan endpoint saldo mengembalikan header `Cache-Control: no-store`.

---

← [29 · Testing lanjutan](../29-testing-lanjutan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [31 · Background jobs & scheduling](../31-background-jobs-dan-scheduling/README.md) →
