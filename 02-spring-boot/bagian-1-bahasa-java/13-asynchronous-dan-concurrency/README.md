<!-- status:draft -->

# Modul 13 · Asynchronous & concurrency

> **Track:** Spring Boot (Java) · **Bagian I:** Bahasa dari nol (Java) · **Level:** Pemula · **Estimasi:** ±6 jam

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membedakan peran [thread](../../../05-lampiran/glosarium.md#thread) sistem operasi (`platform thread`), `Runnable`, dan [ExecutorService](../../../05-lampiran/glosarium.md#executorservice) dalam mengelola [thread pool](../../../05-lampiran/glosarium.md#thread-pool) di JVM.
2. Menyusun komposisi operasi non-blocking memakai `Future` dan [CompletableFuture](../../../05-lampiran/glosarium.md#completablefuture) (`supplyAsync`, `thenCombine`, `allOf`) untuk menggabungkan panggilan layanan secara paralel.
3. Memanfaatkan [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) (Project Loom) via `Executors.newVirtualThreadPerTaskExecutor()` untuk konkurensi I/O berskala jutaan task sekaligus memahami fenomena pinning (termasuk penghapusan pinning pada blok `synchronized` di **Java 24–25 / JEP 491**).
4. Melindungi integritas data bersama untuk mencapai [thread safety](../../../05-lampiran/glosarium.md#thread-safety) memakai `synchronized`, `ReentrantLock`, kelas atomik (`AtomicLong` / `AtomicInteger`), dan [ConcurrentHashMap](../../../05-lampiran/glosarium.md#concurrenthashmap).
5. Menggunakan [ScopedValue](../../../05-lampiran/glosarium.md#scopedvalue) (**JEP 506**, berstatus final di JDK 25) sebagai pengganti `ThreadLocal` yang lebih aman untuk menyalurkan konteks permintaan lintas ribuan virtual thread, serta mengenal model [structured concurrency](../../../05-lampiran/glosarium.md#structured-concurrency) (`StructuredTaskScope.open()` pada **JEP 505 preview JDK 25**).

---

## Konsep

Dalam arsitektur perbankan **Bank Rekaan Nusantara**, sebuah permintaan pengecekan kelayakan kredit atau pencairan transaksi sering memanggil tiga sumber sekaligus: membaca saldo rekening inti dari PostgreSQL, mengambil limit harian dari Redis, dan menghubungi gateway skor risiko mitra. Jika ketiga panggilan tersebut dijalankan berurutan secara sinkron di satu thread OS konvensional (yang menghabiskan sekitar ~1 MB memori stack per thread), kapasitas server cepat terbentur batas jumlah thread OS padahal hampir seluruh waktu eksekusi hanya habis menunggu respons jaringan.

Di sisi lain, membiarkan banyak thread menyentuh saldo, counter, atau cache bersama tanpa sinkronisasi memicu [race condition](../../../05-lampiran/glosarium.md#race-condition) yang merusak konsistensi laporan akuntansi bank. Java 25 menyatukan dua dunia terbaik: kode gaya sekuensial sederhana yang sangat skalabel melalui **Virtual Threads** + **ScopedValue**, berpadu dengan komposisi deklaratif `CompletableFuture` dan struktur data aman thread.

```
Model Konkurensi Bank Rekaan Nusantara di JDK 25
   │
   ├──► Orkestrasi Tugas & I/O Skala Besar
   │       ├─► Platform Thread Pool vs Virtual Threads ('Executors.newVirtualThreadPerTaskExecutor()')
   │       ├─► Komposisi Asinkron ('CompletableFuture.supplyAsync(..., exec).thenCombine(...)')
   │       └─► Structured Concurrency (JEP 505 Preview: 'StructuredTaskScope.open()')
   │
   ├──► Aliran Konteks Aman
   │       └─► ScopedValue (JEP 506 FINAL JDK 25): immutable per-scope, zero leak di thread pool
   │
   └──► Keamanan State Bersama (Thread Safety)
           └─► AtomicLong | ReentrantLock | synchronized (bebas pinning di JDK 24+) | ConcurrentHashMap
```

### 1. Thread, `Runnable`, dan `ExecutorService` (`AutoCloseable`)

Membuat thread manual satu per satu lewat `new Thread(() -> ...).start()` sangat mahal karena setiap platform thread memetakan 1-ke-1 ke thread kernel sistem operasi dan tidak mudah dibatasi jumlahnya maupun dikumpulkan hasilnya. Sebagai gantinya, paket `java.util.concurrent` menyediakan **[ExecutorService](../../../05-lampiran/glosarium.md#executorservice)** untuk memisahkan pengiriman tugas (`Runnable` untuk tugas tanpa hasil, atau `Callable<T>` yang mengembalikan nilai `Future<T>`) dari kebijakan pengelolaan thread-nya.

Dua fitur penting pada `ExecutorService` di Java modern:
- Sejak **Java 19+**, `ExecutorService` mengimplementasikan `AutoCloseable`. Anda cukup membungkusnya dengan **`try (var executor = Executors.newVirtualThreadPerTaskExecutor()) { ... }`**: saat keluar dari kurung kurawal `try`, runtime otomatis memanggil `executor.close()` yang menunggu seluruh task selesai dengan rapi sebelum berlanjut ke baris berikutnya!
- Pilihan pabrik `Executors`: `newFixedThreadPool(n)` cocok membatasi pekerjaan CPU-bound berat agar tidak melampaui jumlah core CPU, sedangkan `newVirtualThreadPerTaskExecutor()` menciptakan satu virtual thread ringan khusus untuk setiap tugas I/O tanpa memakai pool berkapasitas tetap yang perlu ditebak-tebak ukurannya.

Perlu dipahami pula perbedaan tiga metode penghentian `ExecutorService` dalam siklus hidup aplikasi: `shutdown()` menolak pengiriman tugas baru sambil tetap menunggu seluruh tugas di antrean rampung, `shutdownNow()` langsung mengirimkan sinyal interupsi (`Thread.interrupt()`) ke tugas yang sedang berjalan dan mengembalikan daftar tugas yang belum sempat dieksekusi, sedangkan `close()` pada `AutoCloseable` (JDK 19+) menjalankan penghentian graceful secara otomatis dan menunggu hingga seluruh worker selesai (atau meneruskan interupsi bila thread pemanggil ikut di-interrupt). Untuk memudahkan observabilitas di produksi **Bank Rekaan Nusantara**, beri awalan nama bermakna saat membuat pabrik virtual thread via `Thread.ofVirtual().name("kliring-", 0).factory()`. Nama yang jelas membantu insinyur langsung mengenali tugas kliring atau pengecekan saldo ketika mengambil thread dump berformat JSON menggunakan utilitas bawaan JDK `jcmd <pid> Thread.dump_to_file -format=json dump.json` saat menelusuri lonjakan latensi.

### 2. `Future<T>` vs `CompletableFuture<T>`

`executor.submit(callable)` menghasilkan objek `Future<T>`. Kelemahan `Future` klasik adalah pemanggilan `.get()` bersifat memblokir dan sulit untuk merangkai hasil dua atau tiga panggilan I/O secara otomatis tanpa mengatur urutan `.get()` secara manual.

**[CompletableFuture](../../../05-lampiran/glosarium.md#completablefuture)** melengkapi `Future` dengan kemampuan komposisi pipa non-blocking:
- `CompletableFuture.supplyAsync(supplier, executor)`: selalu teruskan executor pilihan Anda (misalnya `vtExecutor` virtual threads!) agar tidak bergantung semata pada `ForkJoinPool.commonPool()`.
- Transformasi lanjutan: `.thenApply(fn)` mengubah hasil di stage berikutnya, `.thenCompose(fn)` meratakan panggilan async berantai berikutnya (setara `flatMap`), dan `.thenCombine(lain, penggabung)` menggabungkan dua panggilan paralel independen (seperti `fSaldo` + `fLimit`) begitu keduanya selesai.
- Pemulihan error: `.exceptionally(ex -> fallback)` atau `.handle((hasil, ex) -> ...)` menangani kegagalan tahap async dengan aman tanpa menjatuhkan pipeline utama.

Ketika jumlah sub-panggilan paralel dinamis (misalnya mengecek status 12 rekening giro secara bersamaan), Anda dapat memakai `CompletableFuture.allOf(daftarFuture.toArray(CompletableFuture[]::new))` yang mengembalikan `CompletableFuture<Void>` sebagai penghalang sinkronisasi sampai semua tugas tuntas. Selain itu, jangan pernah memanggil endpoint eksternal tanpa batas waktu: pasang guard SLA langsung di pipeline menggunakan `.orTimeout(500, TimeUnit.MILLISECONDS)` agar tugas otomatis gagal melempar `TimeoutException` jika mitra lambat merespons, atau `.completeOnTimeout(nilaiCadangan, 500, TimeUnit.MILLISECONDS)` apabila layanan bisnis mengizinkan degradasi terkendali memakai nilai default ketika batas waktu terlewati.

### 3. Virtual Threads (Project Loom) dan Mitos Pinning di JDK 25

**[Virtual threads](../../../05-lampiran/glosarium.md#virtual-threads)** (final sejak Java 21 LTS lewat JEP 444) adalah thread ringan yang dijadwalkan langsung oleh JVM di atas sejumlah kecil carrier thread platform OS, dengan stack memori yang tumbuh menyusut dinamis di heap. Ketika sebuah virtual thread melakukan pemanggilan blocking I/O (seperti JDBC query, socket jaringan, `Thread.sleep`, atau `Future.get()`), JVM melakukan operasi **unmount**: membebaskan carrier thread agar bisa menjalankan ratusan ribu virtual thread lain seketika!

Satu detail sangat penting yang wajib diperbarui pada pemahaman Anda di era **Java 25**:
- Di Java 21–23 dulu, jika virtual thread memasuki blok **`synchronized`** lalu memanggil operasi I/O blocking di dalamnya, virtual thread tersebut mengalami **pinning** (terkunci menempel ke carrier thread OS sehingga carrier thread tidak bisa dilepas untuk tugas lain)—sehingga programmer disarankan mengganti semua `synchronized` ke `ReentrantLock`.
- Mulai **JDK 24 dan penuh di JDK 25 (JEP 491: Synchronize Virtual Threads without Pinning)**, JVM telah menyempurnakan implementasi monitor objek! Virtual thread sekarang **tidak lagi mengalami pinning saat melakukan blocking di dalam `synchronized`**! Pinning sekarang hampir hanya terjadi bila eksekusi sedang berada di dalam panggilan kode native C/JNI (`native method`). Meski demikian, `ReentrantLock` tetap unggul saat Anda membutuhkan fitur lanjutan seperti `tryLock(timeout)` atau dukungan fairness dan `Condition` terpisah.

Untuk membantu memilih mekanisme eksekusi paralel yang tepat di layanan Java 25, perhatikan perbandingan ketiganya berikut ini:

| Dimensi Teknis | Platform Thread Pool (`FixedThreadPool`) | Virtual Threads (`newVirtualThreadPerTaskExecutor`) | `CompletableFuture` Paralel |
| :--- | :--- | :--- | :--- |
| **Biaya per Tugas** | Mahal (~1 MB stack kernel OS per thread) | Sangat murah (ratusan byte di heap, di-unmount otomatis saat I/O) | Mengikuti executor yang dipasang di argumen kedua |
| **Cocok Untuk** | Komputasi CPU-bound berat terbatas sejumlah core | I/O jaringan, HTTP client, query JDBC, dan ribuan request serentak | Menggabungkan 2–5 sub-panggilan asinkron paralel memakai `thenCombine` / `allOf` |
| **Gaya Penulisan** | Imperatif blok `try/catch` biasa | Imperatif linier mudah dibaca serta ramah stack trace | Pipeline fungsional berbasis callback tahap demi tahap |

### 4. Sinkronisasi: `synchronized`, `ReentrantLock`, Atomic, dan `ConcurrentHashMap`

Meskipun virtual threads murah, banyak tugas yang berjalan paralel tetap tunduk pada aturan memori konkurensi:

| Alat Sinkronisasi | Mekanisme Kerja | Kapan Dipilih di Spring Boot / JDK 25 |
| :--- | :--- | :--- |
| **`AtomicLong` / `AtomicInteger`** | Instruksi atomik hardware Compare-And-Swap (CAS) tanpa mutex | Penghitung metrik, ID urutan, atau status flag tunggal yang diperbarui tinggi |
| **`synchronized`** | Monitor lock intrinsik per objek yang sederhana | Blok sinkronisasi singkat (kini bebas pinning di JDK 24–25) |
| **`ReentrantLock`** | Penguncian eksplisit lewat `lock()` dalam `try { ... } finally { unlock(); }` | Saat butuh `tryLock(durasi)` berbatas waktu atau penguncian bersyarat (`Condition`) |
| **`ConcurrentHashMap`** | Hash table aman thread dengan lock per-bucket berkapasitas tinggi | Cache memori lokal, penghitung frekuensi per tenant via `.merge(k, 1, Integer::sum)` |

Ingat aturan kunci memakai **`ReentrantLock`**: **selalu** panggil `.lock()` tepat di luar blok `try` dan letakkan `.unlock()` di dalam baris pertama blok **`finally`** agar lock tidak pernah terkunci selamanya jika baris di dalam `try` melempar exception!

Selain keempat alat utama di atas, dua instrumen standar lain yang sangat krusial di backend Java 25 adalah:

1. **`Semaphore` (`SemaphoreSlim`-nya Java) untuk throttling resource eksternal**: Karena jutaan virtual thread sangat ringan diciptakan, jika seluruhnya langsung menghantam API pembayaran eksternal atau connection pool database 20 koneksi, downstream sistem akan langsung kewalahan. Membungkus pemanggilan eksternal dengan `semaphore.acquire()` dan `semaphore.release()` di dalam `try/finally` bertindak sebagai pintu batas maksimal (rate bulkhead) yang adil dan bebas pinning.
2. **Menangani `InterruptedException` dengan benar**: Berbeda dari pembatalan kooperatif via token di C# dan JS, pembatalan di Java menggunakan sinyal interrupt pada thread dan melempar `InterruptedException`. Apabila Anda menangkap `InterruptedException`, jangan menelannya! Segera pulihkan status interupsi thread pemanggil dengan memanggil **`Thread.currentThread().interrupt();`** sebelum melempar exception domain keluar agar caller atau `ExecutorService` di atasnya tahu bahwa thread sedang diminta berhenti.

### 5. `ScopedValue` (JEP 506 Final di JDK 25) dan Structured Concurrency (JEP 505 Preview)

Dahulu aplikasi Java memanfaatkan `ThreadLocal<String>` untuk menyimpan correlation ID atau kode cabang lintas pemanggilan method service. Namun pada model jutaan virtual thread, `ThreadLocal` punya tiga cacat serius: bisa diubah kapan saja dari bawah (`set`), mudah membocorkan memori jika lupa memanggil `.remove()` pada thread pool yang didaur ulang, serta boros memori saat diwariskan (`InheritableThreadLocal`) ke banyak sub-tugas.

**Java 25 memfinalkan [ScopedValue](../../../05-lampiran/glosarium.md#scopedvalue) (JEP 506)** sebagai pengganti modern yang aman:
1. Nilai diikat bersifat **immutable** dan hanya hidup selama lingkup pemanggilan lambda `ScopedValue.where(KODE_CABANG, "CABANG-JKT-01").call(...)`. Begitu eksekusi keluar dari `.call(...)`, ikatan otomatis lenyap bebas bocor memori!
2. Virtual thread anak yang diciptakan di dalam scope terstruktur otomatis **mewarisi akses baca bersama** (tanpa menyalin peta besar per thread).

Melengkapi ScopedValue, **[Structured Concurrency](../../../05-lampiran/glosarium.md#structured-concurrency) (JEP 505 — Preview ke-5 di JDK 25)** memodelkan paralelisme persis seperti struktur blok pemrograman prosedural via **`StructuredTaskScope.open()`**. Pada rilis JDK 25 ini, metode pabrik statis `.open()` menyediakan perilaku default pembatalan fail-fast terstruktur (setara pola shutdown on failure) dan juga menerima objek `Joiner` kustom apabila ingin mengambil hasil pertama yang berhasil (any successful) maupun mengumpulkan seluruh sub-tugas selesai. Ketika sub-tugas `saldoTask` dan `kursTask` di-`fork` di dalam `try (var scope = StructuredTaskScope.open())`, kedua tugas diikat masa hidupnya ke blok `try`: jika `saldoTask` gagal lebih dulu, scope otomatis membatalkan `kursTask` yang masih berjalan serta memastikan tidak ada satu pun thread yatim (orphan thread) tersisa sesudah blok ditutup (`--enable-preview --release 25`).

> [!IMPORTANT]
> **Di production:** Jangan melakukan pooling terhadap virtual thread (seperti membuat `Executors.newFixedThreadPool(100, Thread.ofVirtual().factory())`)! Virtual thread dirancang murah sekali pakai: buat satu virtual thread baru untuk setiap request atau tugas I/O via `Executors.newVirtualThreadPerTaskExecutor()`. Jika Anda ingin membatasi jumlah request bersamaan ke database atau gateway eksternal agar tidak kewalahan, batasi menggunakan `Semaphore` dengan `permits` terbatas.

> [!WARNING]
> **Jebakan:** Menggunakan **`HashMap` biasa** secara bersamaan dari beberapa thread atau virtual thread bisa merusak internal node table hingga memicu `ConcurrentModificationException`, kehilangan entri pembaruan, atau bahkan hang mutlak di loop pencarian node. Gunakan `ConcurrentHashMap` beserta method atomik `.merge(...)` atau `.compute(...)`, dan hindari pola cek-lalu-tulis terpisah seperti `if (!map.containsKey(k)) map.put(k, v)`!

> [!NOTE]
> **Yang baru di versi berikutnya:** Perjalanan ke **Java 25 LTS** menyelesaikan dua batu penjuru Proyek Loom: **JEP 491** menghapus bug pinning pada blok `synchronized` sehingga ratusan library JDBC lawas langsung ramah virtual threads tanpa modifikasi kode, sedangkan **JEP 506 (`ScopedValue`)** berstatus final standar tanpa flag preview—sementara **JEP 505 (`StructuredTaskScope.open()`)** terus disempurnakan API-nya di preview ke-5 dengan metode pabrik statis baru `.open()` pada JDK 25.

---

## Praktik

Pada latihan utama ini kita menyiapkan dua kelas di folder `02-spring-boot/bagian-1-bahasa-java/13-asynchronous-dan-concurrency/kode/src/com/example/belajar/konkurensi/`: kelas utama `KonkurensiBank.java` yang 100% memakai fitur final **JDK 25 standar**, dan kelas `StructuredConcurrencyPreview.java` khusus untuk memverifikasi JEP 505 dengan `--enable-preview`.

### Program utama konkurensi & virtual threads: `KonkurensiBank.java`

```java
// File: src/com/example/belajar/konkurensi/KonkurensiBank.java
package com.example.belajar.konkurensi;

import java.lang.ScopedValue;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.locks.ReentrantLock;

public final class KonkurensiBank {

    // Java 25 ScopedValue (JEP 506 — Final): konteks per-eksekusi yang aman & immutable
    private static final ScopedValue<String> KODE_CABANG = ScopedValue.newInstance();

    private KonkurensiBank() {}

    public static void main(String[] args) throws Exception {
        System.out.println("=== Bank Rekaan Nusantara — Concurrency & Virtual Threads Java 25 ===");

        // 1. Virtual Threads ExecutorService (AutoCloseable sejak Java 19) + Future + ScopedValue
        boolean semuaVirtual;
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            Future<Boolean> cekVirtual = executor.submit(() -> Thread.currentThread().isVirtual());
            semuaVirtual = cekVirtual.get();

            // 2. CompletableFuture paralel non-blocking di atas Virtual Threads
            var fSaldo = CompletableFuture.supplyAsync(() -> new BigDecimal("2500000.00"), executor);
            var fLimit = CompletableFuture.supplyAsync(() -> new BigDecimal("500000.00"), executor);
            BigDecimal gabungan = fSaldo.thenCombine(fLimit, BigDecimal::add).join();

            // 3. Sinkronisasi thread-safe: ReentrantLock, AtomicLong, dan ConcurrentHashMap
            var kunci = new ReentrantLock();
            AtomicLong hitAtomic = new AtomicLong(0);
            int[] hitLock = {0};
            var rekapMap = new ConcurrentHashMap<String, Integer>();

            List<Future<?>> futures = new ArrayList<>();
            for (int i = 0; i < 30; i++) {
                futures.add(executor.submit(() -> {
                    hitAtomic.incrementAndGet();
                    kunci.lock();
                    try {
                        hitLock[0]++;
                    } finally {
                        kunci.unlock();
                    }
                    rekapMap.merge("JKT", 1, Integer::sum);
                }));
            }
            for (var f : futures) {
                f.get();
            }

            // 4. ScopedValue (JEP 506) di dalam scope terkendali
            String hasilScope = ScopedValue.where(KODE_CABANG, "CABANG-JKT-01")
                    .call(() -> KODE_CABANG.get() + "#OK");

            System.out.printf("VirtualThread=%b | CompletableCombine=%s%n", semuaVirtual, gabungan.toPlainString());
            System.out.printf("ThreadSafety: atomic=%d | lock=%d | map=%d | ScopedValue=%s%n",
                    hitAtomic.get(), hitLock[0], rekapMap.get("JKT"), hasilScope);
        }
    }
}
```

### Demo Structured Concurrency Preview (JEP 505 — JDK 25): `StructuredConcurrencyPreview.java`

```java
// File: src/com/example/belajar/konkurensi/StructuredConcurrencyPreview.java
package com.example.belajar.konkurensi;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.concurrent.StructuredTaskScope;

// JEP 505 Structured Concurrency (Fifth Preview di JDK 25): dijalankan dengan --enable-preview --release 25
public final class StructuredConcurrencyPreview {

    public static void main(String[] args) throws Exception {
        try (var scope = StructuredTaskScope.open()) {
            var saldoTask = scope.fork(() -> new BigDecimal("4000000.00"));
            var kursTask = scope.fork(() -> new BigDecimal("1.00"));
            scope.join();

            BigDecimal total = saldoTask.get()
                    .multiply(kursTask.get())
                    .setScale(2, RoundingMode.HALF_UP);
            System.out.println("StructuredPreview total=" + total.toPlainString());
        }
    }
}
```

Jalankan pemeriksaan terpadu pada Temurin 25 dengan `pwsh -NoProfile -File .\kode\uji.ps1`. Output standar `KonkurensiBank`:

```text
=== Bank Rekaan Nusantara — Concurrency & Virtual Threads Java 25 ===
VirtualThread=true | CompletableCombine=3000000.00
ThreadSafety: atomic=30 | lock=30 | map=30 | ScopedValue=CABANG-JKT-01#OK
```

Dan output `StructuredConcurrencyPreview` (dijalankan memakai `--enable-preview`):

```text
StructuredPreview total=4000000.00
```

Perhatikan bagaimana 30 virtual thread yang diluncurkan serentak bersama seluruh penghitungnya tepat berakhir pada angka `30` di `AtomicLong`, `ReentrantLock`, maupun `ConcurrentHashMap.merge(...)`, sementara `ScopedValue.where(KODE_CABANG, ...).call(...)` menyuntikkan identitas cabang secara deterministik lalu membersihkannya seketika saat pemanggilan berakhir.

Cermati pula pola komposisi dua langkah pada contoh `KonkurensiBank` dan `StructuredConcurrencyPreview`: pada program pertama, `fSaldo` dan `fLimit` dijadwalkan berjalan paralel di atas `vtExecutor` lalu digabungkan saat keduanya selesai memakai `thenCombine(fLimit, BigDecimal::add)`. Sedangkan di kelas preview `StructuredConcurrencyPreview`, blok `try (var scope = StructuredTaskScope.open())` mengikat kedua sub-tugas `saldoTask` dan `kursTask` ke ruang lingkup blok metode; ketika `scope.join()` selesai, hasil keduanya dijamin aman diambil lewat `.get()` tanpa pernah meninggalkan tugas latar belakang yang menggantung meskipun salah satu cabang melempar kegagalan.

---

## Konvensi & best practice production

1. **Aktifkan dukungan virtual threads bawaan di Spring Boot (`spring.threads.virtual.enabled=true`)** saat beban layanan dominan melakukan I/O jaringan atau database JDBC, sembari tetap mengandalkan `ReentrantLock` / `Semaphore` apabila ada jalur kritis yang mengakses resource terbatas eksternal.
2. **Selalu teruskan executor spesifik ke `CompletableFuture.supplyAsync(..., executor)`** supaya tugas asinkron Anda berjalan di atas virtual threads atau executor terisolasi, bukan berebut dengan `ForkJoinPool.commonPool()` default yang kapasitasnya hanya sejumlah core CPU.
3. **Bungkus setiap `ExecutorService` dengan `try-with-resources`** ketika memiliki lifecycle lokal (misalnya tugas batch per job), memastikan seluruh worker di dalamnya tuntas cleanly sebelum method kembali.
4. **Utamakan `ScopedValue` daripada `ThreadLocal` di Java 25** untuk membawa konteks korelasi log, autentikasi, atau kode tenant karena kontraknya immutable dan terhindar dari kebocoran memori thread pool.
5. **Gunakan method atomik komposit seperti `ConcurrentHashMap.merge(...)` atau `.computeIfAbsent(...)`** ketimbang melakukan pola cek manual `get()` diikuti `put()` yang menyimpan celah race condition.
6. **Pulihkan flag interupsi via `Thread.currentThread().interrupt()` setiap kali menangkap `InterruptedException`**, supaya mekanisme pembatalan gracefully shutdown di Spring Boot tidak terputus di tengah jalan.
7. **Pisahkan beban CPU-bound murni dari pool I/O virtual threads apabila perlu mengatur kuota CPU:** meskipun virtual threads bagus untuk jutaan tugas tunggu I/O, pekerjaan enkripsi atau kalkulasi berat serentak sebaiknya dibatasi jumlah paralelnya sesuai `Runtime.getRuntime().availableProcessors()` agar tidak terjadi kontensi konteks berlebihan di carrier threads.

---

## Kesalahan umum (anti-pattern)

### 1. Pola Check-Then-Act terpisah di `ConcurrentHashMap`

```java
// Pseudo-code (salah — antara containsKey dan put ada jendela waktu race condition!)
if (!rekapMap.containsKey("JKT")) {
    rekapMap.put("JKT", 1);
} else {
    rekapMap.put("JKT", rekapMap.get("JKT") + 1); // Nilai pembaruan thread lain tertimpa!
}
```

Sekalipun `ConcurrentHashMap` aman per method individualnya, merangkai dua panggilan terpisah menciptakan race condition antar-thread! Selalu ganti menjadi operasi tunggal atomik `rekapMap.merge("JKT", 1, Integer::sum);`.

### 2. Memanggil `.unlock()` di luar blok `finally` pada `ReentrantLock`

Jika baris di tengah wilayah kritis melempar exception sedangkan `lock.unlock()` ditulis sesudah blok tanpa `finally`, lock akan tetap terpegang selamanya dan seluruh thread lain aplikasi membeku mengalami deadlock permanen. Selalu letakkan `lock.lock()` tepat sebelum `try { ... } finally { lock.unlock(); }`.

### 3. Membatasi virtual threads memakai fixed pool kecil tanpa alasan yang tepat

Menulis `Executors.newFixedThreadPool(10, Thread.ofVirtual().factory())` menggabungkan konsep yang salah: tujuan virtual threads adalah agar tiap permintaan bisa berjalan di virtual thread-nya sendiri dengan bebas, sedangkan pembatasan konkurensi ke downstream API atau database sebaiknya dilakukan memakai `java.util.concurrent.Semaphore` atau ukuran `HikariCP` connection pool.

### 4. Lupa membersihkan `ThreadLocal` atau menggunakan `ScopedValue` di luar `.call()` / `.run()`

Berbeda dengan `ThreadLocal.get()` yang mengembalikan `null` saat belum di-set, memanggil `KODE_CABANG.get()` pada `ScopedValue` di luar blok `.where(...).call(...)` langsung melempar `NoSuchElementException`. Jika konteks bersifat opsional, periksa dulu memakai `.isBound()` atau gunakan `.orElse(...)`.

### 5. Mengandalkan `ForkJoinPool.commonPool()` default untuk tugas JDBC / HTTP di `CompletableFuture`

Memanggil `CompletableFuture.supplyAsync(() -> repo.cariSaldo())` tanpa meneruskan argumen kedua `executor` memaksa tugas database blocking itu berjalan di `ForkJoinPool.commonPool()` yang jumlah worker thread-nya hanya sejumlah core CPU dikurangi satu! Saat 16 request lambat datang bersama, common pool langsung macet dan menghentikan fitur lain seperti parallel streams di seluruh JVM. Selalu teruskan executor virtual thread (`Executors.newVirtualThreadPerTaskExecutor()`) atau pool khusus I/O.

### 6. Mengabaikan `InterruptedException` tanpa mengembalikan flag interupsi

```java
// Pseudo-code (salah — memadamkan sinyal stop JVM/Executor sehingga worker gagal berhenti!)
try {
    Thread.sleep(100);
} catch (InterruptedException ex) {
    // Dibiarkan kosong: thread pemanggil tidak tahu pernah di-interrupt!
}
```

Ketika layanan atau executor dihentikan saat graceful shutdown, JVM mengirimkan sinyal interupsi lewat `InterruptedException`. Menangkapnya lalu membiarkannya kosong menghapus bendera `interrupted` pada thread tersebut sehingga loop worker di atasnya tetap terus berjalan menghambat proses keluar aplikasi. Selalu panggil `Thread.currentThread().interrupt();` sebelum melempar exception pembungkus atau keluar dari method.

---

## Di dunia nyata

Dalam layanan **Spring Boot 4** di atas **JDK 25** milik **Bank Rekaan Nusantara**, fitur-fitur konkurensi modul ini diterapkan langsung pada tingkat infrastruktur:

1. **Spring Boot Web & RestClient dengan Virtual Threads**: Dengan mengaktifkan `spring.threads.virtual.enabled=true` dan memakai klien sinkron modern `RestClient` maupun JDBC `JdbcClient` di atas **JDK 25**, setiap permintaan HTTP ke endpoint transfer dilayani oleh satu virtual thread tersendiri yang super-ringan tanpa memicu pinning di `synchronized` berkat JEP 491. Developer menulis kode linier yang mudah di-debug tanpa kerumitan callback reaktif `Mono`/`Flux`.
2. **Agregasi Skor Risiko Paralel (`CompletableFuture` + `StructuredTaskScope`)**: Saat validasi kredit perlu memanggil layanan BI Checking internal dan gateway mitra secara bersamaan, `CompletableFuture.supplyAsync(..., virtualExecutor)` menggabungkan kedua hasil dengan `thenCombine` dan timeout terukur sehingga waktu tunggu endpoint turun separuhnya.
3. **Pelacakan Tenant & Correlation ID via `ScopedValue`**: Request filter menyimpan `traceId` dan `kodeTenant` ke `ScopedValue` sebelum meneruskan alur ke `@Service`, memastikan seluruh log SLF4J maupun pemanggilan sub-tugas memiliki konteks audit persis tanpa risiko kebocoran antar-pengguna.

```
HTTP Request -> Tomcat/Jetty Virtual Thread Executor (JDK 25)
  └─► Filter: ScopedValue.where(TENANT_CTX, "BANK-REKAAN").call(...)
        ├─► Service Paralel: CompletableFuture.supplyAsync(..., vtExecutor)
        ├─► State Aman: ConcurrentHashMap.merge(...) / AtomicLong / ReentrantLock
        └─► Cleanup scope otomatis bebas bocor memori saat HTTP response terkirim
```

Dengan fondasi konkurensi JDK 25 ini, **Bank Rekaan Nusantara** sanggup menskalakan layanan pemrosesan transaksi hingga puluhan ribu permintaan bersamaan menggunakan alur pemrograman linier yang mudah dipelihara, sekaligus memproteksi integritas saldo dan jejak audit dari segala bentuk race condition maupun kebocoran konteks.

---

## Latihan

Kerjakan keempat latihan di bawah ini untuk mempraktikkan konkurensi JDK 25 di **Bank Rekaan Nusantara**, lalu uji seluruhnya otomatis melalui `pwsh -NoProfile -File .\kode\uji.ps1`.

1. **Latihan 1 · `CompletableFuture` di atas Virtual Threads (`CompletableFutureDanVirtual.java`)**: Buat program single-file `solusi/latihan-1/CompletableFutureDanVirtual.java` memakai `Executors.newVirtualThreadPerTaskExecutor()`, verifikasi `Thread.currentThread().isVirtual()`, lalu gabungkan nilai `120000.00` dan `80000.00` menggunakan `thenCombine(..., BigDecimal::add)`.
   *Kriteria selesai:* Dijalankan lewat `java .\solusi\latihan-1\CompletableFutureDanVirtual.java` mencetak tepat `CF_VIRTUAL_SUM=200000.00`. Pembanding: [Latihan 1](./solusi/latihan-1/CompletableFutureDanVirtual.java).

2. **Latihan 2 · Thread Safety + `ScopedValue` (`LockAtomicDanScopedValue`)**: Buat class `com.example.belajar.konkurensi.latihan2.LockAtomicDanScopedValue` yang meluncurkan 40 virtual thread untuk memutakhirkan `AtomicInteger`, `ReentrantLock`, dan `ConcurrentHashMap`, lalu membaca `ScopedValue` bernilai `"BANK-REKAAN"`.
   *Kriteria selesai:* Output mencetak tepat `Atomic=40 | Lock=40 | Map=40 | Scoped=BANK-REKAAN`. Pembanding: [Latihan 2](./solusi/latihan-2/src/com/example/belajar/konkurensi/latihan2/LockAtomicDanScopedValue.java).

3. **Latihan 3 · Uji Structured Concurrency JEP 505 Preview (`StructuredTaskScopePreview`)**: Buat class `com.example.belajar.konkurensi.latihan3.StructuredTaskScopePreview` yang menjalankan dua sub-tugas `scope.fork(...)` dengan `StructuredTaskScope.open()`, memanggil `scope.join()`, dan menggabungkan keduanya (`--enable-preview --release 25`).
   *Kriteria selesai:* Output mencetak tepat `SCOPE_JOIN=SALDO_OK+LIMIT_OK`. Pembanding: [Latihan 3](./solusi/latihan-3/src/com/example/belajar/konkurensi/latihan3/StructuredTaskScopePreview.java).

4. **Latihan 4 · Aplikasi CLI Pemrosesan Batch Virtual Threads (`BatchKliringCli`)**: Buat aplikasi CLI `com.example.belajar.konkurensi.latihan4.BatchKliringCli` yang menerima argumen `<jumlahItem>` (valid `1..500`), mengeksekusi tugas sejumlah item di `Executors.newVirtualThreadPerTaskExecutor()`, dan mencetak total atau keluar dengan exit code `2` bila input invalid.
   *Kriteria selesai:* Argumen `12` mencetak `KLIRING_SELESAI=12` (exit code `0`), sedangkan `0` keluar dengan kode `2`. Pembanding: [Latihan 4](./solusi/latihan-4/src/com/example/belajar/konkurensi/latihan4/BatchKliringCli.java).

---

## Ringkasan

- Kelola tugas asinkron dan paralel secara aman lewat [ExecutorService](../../../05-lampiran/glosarium.md#executorservice) (`try-with-resources`), gabungkan hasil non-blocking via [CompletableFuture](../../../05-lampiran/glosarium.md#completablefuture), dan manfaatkan [virtual threads](../../../05-lampiran/glosarium.md#virtual-threads) JDK 25 untuk skalabilitas I/O berbiaya memori super-rendah tanpa pinning `synchronized`.
- Lindungi [thread safety](../../../05-lampiran/glosarium.md#thread-safety) state bersama memakai kelas atomik (`AtomicLong`), `ReentrantLock` (`unlock` wajib di `finally`), serta method atomik di [ConcurrentHashMap](../../../05-lampiran/glosarium.md#concurrenthashmap) seperti `.merge()`.
- Alirkan konteks eksekusi aman dan immutable di Java 25 memakai [ScopedValue](../../../05-lampiran/glosarium.md#scopedvalue) (JEP 506 final), serta kenali masa depan pengelolaan sub-tugas terikat scope melalui [structured concurrency](../../../05-lampiran/glosarium.md#structured-concurrency) (`StructuredTaskScope.open()`, JEP 505 preview).
- Selalu batasi pemakaian konkurensi ke database atau API mitra eksternal dengan `Semaphore` alih-alih membuat pool tetap di atas virtual threads, dan selalu pulihkan status interupsi thread pemanggil (`Thread.currentThread().interrupt()`) di dalam blok `catch (InterruptedException)`.

---

## Referensi resmi

- [Java Tutorials (Dev.java) — Virtual Threads & Concurrency](https://dev.java/learn/virtual-threads/)
- [JEP 491 — Synchronize Virtual Threads without Pinning (JDK 24+)](https://openjdk.org/jeps/491)
- [JEP 506 — Scoped Values (Final in JDK 25)](https://openjdk.org/jeps/506)
- [JEP 505 — Structured Concurrency (Fifth Preview, JDK 25)](https://openjdk.org/jeps/505)
- [Java SE 25 Documentation — `CompletableFuture` & `ConcurrentHashMap`](https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/concurrent/package-summary.html)

---

← [12 · Pattern matching & fitur modern](../12-pattern-matching-dan-fitur-modern/README.md) · [Bagian I](../README.md) · [Silabus](../../../SILABUS.md) · [14 · Package, build tool & struktur project](../14-package-build-tool-dan-struktur-project/README.md) →
