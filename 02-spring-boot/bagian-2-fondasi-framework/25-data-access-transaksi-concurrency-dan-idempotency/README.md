# Modul 25 · Data access 3: transaksi, concurrency & idempotency

> **Track:** Spring Boot (Java) · **Bagian II:** Fondasi framework · **Estimasi:** ±6 jam · **Prasyarat:** Modul 23 & 24 (Spring Data JPA, relasi, dan performa query)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Mengonfigurasi `@Transactional` dengan tepat (propagation `REQUIRED` vs `REQUIRES_NEW`, [Isolation level](../../../05-lampiran/glosarium.md#isolation-level), `rollbackFor`, dan menghindari jebakan self-invocation).
2. Menerapkan [Optimistic locking](../../../05-lampiran/glosarium.md#optimistic-locking) memakai `@Version` serta [Pessimistic locking](../../../05-lampiran/glosarium.md#pessimistic-locking) memakai `@Lock(LockModeType.PESSIMISTIC_WRITE)` (`SELECT ... FOR UPDATE`).
3. Mencegah [Deadlock](../../../05-lampiran/glosarium.md#deadlock) pada transfer saldo antardua rekening melalui pengurutan lock (`minId -> maxId`) serta menerapkan mekanisme retry.
4. Menjamin [Idempotency](../../../05-lampiran/glosarium.md#idempotency) endpoint transfer menggunakan header `Idempotency-Key` dan mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`409 Conflict`).

---

## Konsep

### 1. `@Transactional`, Propagation & Jebakan Self-Invocation

Spring AOP membungkus bean `@Service` dengan proxy dinamis. Jika method `a()` di dalam kelas yang sama memanggil `this.b()` yang beranotasi `@Transactional`, panggilan langsung lewat `this` melewati proxy sehingga `@Transactional` di `b()` tidak aktif. Solusinya pisahkan ke bean terpisah atau panggil lewat proxy bean.

### 2. Optimistic (`@Version`), Pessimistic (`FOR UPDATE`) & Idempotency

```mermaid
flowchart LR
    A["POST /api/v1/transfers"] --> B{"Cek Idempotency-Key"}
    B -->|"Replay + Hash Sama"| C["Kembalikan Hasil Tersimpan"]
    B -->|"Key Sama + Hash Beda"| D["409 Conflict (ProblemDetail)"]
    B -->|"Baru"| E["Kunci Rekening Berurutan (minId -> maxId)"]
    E --> F{"Saldo Cukup?"}
    F -->|"Ya"| G["Debit + Kredit + Simpan IdempotencyRecord -> Commit"]
    F -->|"Tidak"| H["Throw InsufficientBalance -> Rollback Atomik"]
```

> [!IMPORTANT]
> **Di production:** Untuk mutasi saldo perbankan dengan kontensi tinggi, gabungkan lock ordering (`minId -> maxId`), `@Version` sebagai pengaman lapis kedua, serta tabel `idempotency_records` unik pada satu transaksi [ACID](../../../05-lampiran/glosarium.md#acid) yang sama.

> [!WARNING]
> **Jebakan:** Secara default, `@Transactional` hanya melakukan rollback untuk `RuntimeException` dan `Error`, bukan checked exception. Gunakan `@Transactional(rollbackFor = Exception.class)` jika alur Anda melempar checked exception.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi aplikasi Spring Boot 4.2.0 (`bank-transaksi`) dengan `RekeningEntity` (`@Version`), `IdempotencyRecordEntity`, `TransferService`, `TransferController` (`/api/v1/transfers`), dan JUnit 5 test memakai H2 in-memory agar berjalan deterministik di lokal dan CI.

```powershell
cd kode\bank-transaksi
.\mvnw.cmd -B test
```

---

## Di dunia nyata

Pada **Mini Core Banking (PT Bank Kenari Contoh)**, dua teller di Jakarta dan Makassar dapat memproses transfer ke rekening tujuan yang sama pada milidetik bersamaan. Dengan pengurutan lock rekening, saldo tidak pernah terkuras ganda dan kegagalan kredit di tengah jalan langsung membatalkan debit secara atomik.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan validator versi optimistic `@Version` untuk mendeteksi pembaruan paralel.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun pengecek `Idempotency-Key` berbasis hash request.
3. **Latihan 3 (`solusi/latihan-3/`):** Rancang fungsi pengurutan ID rekening pengirim dan penerima agar bebas deadlock.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan validator transfer saldo atomik yang melempar exception rollback saat saldo kurang.

---

## Ringkasan dan Referensi resmi

- [Spring Framework Docs: Transaction Management](https://docs.spring.io/spring-framework/reference/data-access/transaction.html)
- [Spring Data JPA Docs: Locking](https://docs.spring.io/spring-data/jpa/reference/jpa/locking.html)

---

## Checkpoint capstone

- [x] Transaksi `@Transactional`, `@Version`, `FOR UPDATE` berurutan, dan `Idempotency-Key` siap diterapkan pada ledger [Capstone Mini Core Banking Milestone M1](../../capstone-core-banking/README.md).

---

**Navigasi:** [← 24 · Data access 2: relasi & performa query](../24-data-access-relasi-dan-performa-query/README.md) · [Bagian II](../README.md) · [Silabus](../../../SILABUS.md) · [26 · Authentication →](../../bagian-3-production-ready/26-authentication/README.md)
