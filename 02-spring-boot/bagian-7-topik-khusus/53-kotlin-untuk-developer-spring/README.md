# Modul 53 — Kotlin untuk Developer Spring (Opsional)

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 52 — JVM Internals & Troubleshooting Production](../52-jvm-internals-dan-troubleshooting-production/README.md) · **Target:** Memahami dasar Kotlin bagi developer Java, [Null Safety](../../../05-lampiran/glosarium.md#null-safety) (`?.`, `?:`), `data class` & `sealed class`, pengantar coroutines (`suspend`) di atas [JVM](../../../05-lampiran/glosarium.md#jvm), serta idiom Spring Boot dengan Kotlin (`kotlin-spring` all-open plugin).

---

## Dasar Kotlin, Null Safety, & Perbandingan dengan Java 25

Kotlin dikompilasi ke bytecode JVM yang sama dengan Java, sehingga bisa berinteroperasi langsung dalam satu project Spring Boot:

1. **Null Safety di Sistem Tipe:** `String` tidak boleh bernilai `null`, sedangkan `String?` boleh `null`. Operator `?.` (safe call) dan `?:` (Elvis operator) menggantikan pemeriksaan `if (x == null)` berulang.
2. **`data class` & `sealed class`:** Mirip dengan `record` dan `sealed interface` di Java 21–25, namun `data class` mendukung default argument dan `copy(...)` bawaan.
3. **Coroutines (`suspend`) vs Virtual Threads:** Coroutines menyediakan structured concurrency lewat `suspend` function dan `Flow`, sedangkan Java 21–25 memakai Virtual Threads dengan kode blocking biasa tanpa mengubah signature method.

```mermaid
flowchart LR
    KT["Kode Kotlin (@Service / @Transactional)"] --> ALL["Plugin kotlin-spring (all-open)"]
    ALL --> BYTE["Bytecode JVM (Class Open)"]
    BYTE --> PROXY["Spring CGLIB Proxy"]
    JV["Modul Java 25 (Record & Sealed)"] <-->|"Interoperabilitas 100%"| KT
```

---

## Spring Boot dengan Kotlin & Jebakan Proxy `final`

- **Idiom Ringkas:** Constructor injection di Kotlin tidak butuh field terpisah (`class AccountService(private val repo: AccountRepo)`), dan `jackson-module-kotlin` memastikan deserialisasi `data class` tanpa constructor kosong berjalan mulus.
- **Kewajiban `kotlin-spring` (`all-open`):** Di Kotlin, semua class dan method bersifat `final` secara default. Karena Spring Boot memakai CGLIB proxy untuk `@Configuration`, `@Service`, dan `@Transactional`, compiler plugin `kotlin-spring` wajib aktif agar class beranotasi Spring otomatis dibuka (`open`).

> [!IMPORTANT]
> **Di production:** Selalu aktifkan `kotlin-maven-plugin` / Gradle `kotlin("plugin.spring")` serta `jackson-module-kotlin` saat menjalankan service Spring Boot berbasis Kotlin agar proxy transaksi dan deserialisasi JSON tidak gagal di runtime.

> [!WARNING]
> **Jebakan:** Menulis class `@Transactional` di Kotlin tanpa plugin `all-open` membuat method tetap `final`, sehingga CGLIB tidak bisa meng-override-nya dan anotasi `@Transactional` diam-diam tidak bekerja.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-kotlin](kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java) memodelkan interoperabilitas Java–Kotlin pada Spring Boot:
- [KotlinInteropBridgeService.java](kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropBridgeService.java) & [KotlinInteropController.java](kode/bank-kotlin/src/main/java/com/example/belajar/KotlinInteropController.java): Bridge null-safety bergaya Elvis (`?:`), pemodelan hasil transfer dengan `sealed interface` + `record` yang setara dengan `sealed class` Kotlin, validator kesiapan proxy `all-open`, serta pemetaan coroutine vs Virtual Threads.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mendukung bagian opsional M5 untuk menulis ulang satu modul kecil dalam Kotlin dan membuktikan interoperabilitas penuh dengan service Java 25 lainnya.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — Elvis Null-Safety Bridge:** Terapkan safe-call dan nilai fallback ala `?.` / `?:` pada DTO nasabah. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Sealed Transfer Outcome:** Modelkan hasil transfer (`Success`, `InsufficientFunds`) memakai `sealed interface` + `record` sebagai padanan Kotlin `sealed class`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — All-Open Proxy Validator:** Periksa apakah class beranotasi `@Transactional` sudah bersifat `open` (tidak `final`) untuk CGLIB proxy. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Coroutine vs Virtual Thread Map:** Petakan padanan konsep `suspend`/`Flow` Kotlin terhadap Virtual Threads/Stream Java 25. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pola interoperabilitas Java–Kotlin, validator proxy `all-open`, dan null-safety bridge siap diterapkan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

← [52 · JVM internals & troubleshooting production](../52-jvm-internals-dan-troubleshooting-production/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [Capstone Mini Core Banking](../../capstone-core-banking/README.md) →
