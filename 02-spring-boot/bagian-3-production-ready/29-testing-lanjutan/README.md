# Modul 29 · Testing lanjutan

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 25 (Transaksi, concurrency & idempotency)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Merancang piramida pengujian Spring Boot yang seimbang antara unit test cepat, test slice (`@WebMvcTest`, `@DataJpaTest`), dan `@SpringBootTest`.
2. Menguji integrasi nyata memakai [Testcontainers](../../../05-lampiran/glosarium.md#testcontainers) + `@ServiceConnection` serta `MockMvc` dan `RestTestClient`.
3. Menerapkan [contract test](../../../05-lampiran/glosarium.md#contract-test) (Spring Cloud Contract) untuk menjamin kompatibilitas skema API antarlayanan seperti gateway BI-FAST.
4. Menegakkan aturan arsitektur lapisan dengan ArchUnit dan mengukur kualitas suite test melalui [mutation testing](../../../05-lampiran/glosarium.md#mutation-testing) (PIT / `pitest`).

---

## Konsep

### 1. Test Slice, Testcontainers & `Clock` Deterministik

```mermaid
flowchart TB
    U["Unit Test Domain (Clock, Luhn BR-36)"] --> S["Test Slice (@WebMvcTest, @DataJpaTest)"]
    S --> I["Integration Test (@SpringBootTest + Testcontainers)"]
    I --> C["Contract Test (BI-FAST) & ArchUnit"]
```

- **Test slice (`@WebMvcTest`, `@DataJpaTest`):** memuat hanya bean web atau JPA sehingga eksekusi jauh lebih cepat dibanding `@SpringBootTest` penuh.
- **Testcontainers + `@ServiceConnection`:** di Spring Boot 4, anotasi `@ServiceConnection` otomatis menyuntikkan URL, username, dan password PostgreSQL/Redis container tanpa menulis `@DynamicPropertySource` manual.
- **`Clock` yang dapat disuntikkan:** logika waktu seperti cut-off EOD atau masa berlaku hold tidak boleh memanggil `Instant.now()` secara statis agar test selalu deterministik.

### 2. Contract Testing, ArchUnit & Mutation Testing

- **Spring Cloud Contract:** memverifikasi bahwa produsen API (atau simulator BI-FAST) memenuhi struktur field, tipe data, dan kode status yang diharapkan konsumen.
- **ArchUnit:** menguji batasan dependensi arsitektur secara otomatis—misalnya `Controller` tidak boleh mengakses `Repository` secara langsung tanpa melewati `Service`.
- **PIT mutation testing (`pitest`):** menyuntikkan mutasi kecil pada bytecode (seperti mengubah `>` menjadi `>=`) untuk mendeteksi test yang terlihat ber-coverage tinggi tetapi tidak benar-benar memeriksa asersi.

> [!IMPORTANT]
> **Di production:** Jalankan unit test, ArchUnit, dan `@WebMvcTest` pada setiap commit PR (< 30 detik), jalankan integration test Testcontainers di pipeline CI utama, dan jadwalkan `pitest` secara berkala pada modul domain kritis seperti kalkulasi bunga atau validasi Luhn.

> [!WARNING]
> **Jebakan:** Menggunakan database H2 in-memory untuk menguji perilaku locking PostgreSQL (`SELECT ... FOR UPDATE` atau `SKIP LOCKED`) sering menyembunyikan bug concurrency yang baru muncul di production. Pakai Testcontainers PostgreSQL untuk test integrasi transaksi.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-testing`) yang mendemonstrasikan:

- `KenariAccountRepository`: penyimpan rekening di memori untuk mengisolasi layer persistence.
- `KenariAccountService`: validasi nomor rekening 10 digit Luhn mod 10 (`BR-36`, seperti `9010000017` dan `9020000015`) dengan `Clock` yang dapat disuntikkan.
- `KenariAccountController`: endpoint `POST /api/v1/accounts/validate` dan `GET /api/v1/accounts/{accountNumber}` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details) untuk nomor rekening tidak valid.
- `BiFastContractVerifier`: pemverifikasi kontrak payload transfer BI-FAST (field wajib `endToEndId`, `sourceAccount`, `targetAccount`, `amount`).
- `BankTestingApplicationTests`: menguji `MockMvc`, determinisme `Clock`, verifikasi kontrak BI-FAST, serta pemeriksaan refleksi aturan dependensi lapisan (ilustrasi ArchUnit: controller tidak boleh bergantung langsung ke repository).

```powershell
cd kode\bank-testing
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Gunakan Test Data Builder:** buat helper pembuat objek rekening/transaksi dengan nilai default valid agar test fokus pada satu skenario yang berubah.
- **Suntikkan `Clock` ke semua service berwaktu:** hindari `Thread.sleep` di suite pengujian.
- **Paksa aturan arsitektur lewat test:** jadikan pelanggaran dependensi lapisan gagal di CI, bukan hanya teguran di code review.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Memakai `Thread.sleep` untuk menguji timeout atau kedaluwarsa | Test lambat dan sering flaky di CI | Suntikkan `java.time.Clock` dan geser waktu di test |
| Mengizinkan controller memanggil repository langsung | Validasi bisnis seperti Luhn (`BR-36`) dan audit terlewati | Terapkan aturan ArchUnit yang melarang akses langsung |
| Menguji hanya jalur sukses tanpa skenario batas | Mutasi `>` menjadi `>=` lolos tanpa terdeteksi | Uji nilai batas tepat di ambang dan jalankan `pitest` |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, setiap pembaruan format pesan transfer BI-FAST diverifikasi dengan contract test sebelum rilis agar tidak memutus komunikasi antarlayanan. Selain itu, seluruh nomor rekening 10 digit cabang `901` (`9010000017`) dan `902` (`9020000015`) diuji dengan tes batas Luhn dan aturan arsitektur ArchUnit.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `LuhnAccountValidator` untuk nomor rekening 10 digit `BR-36` (`9010000017` valid, digit cek salah ditolak).
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `AccountTestBuilder` dengan pola fluent builder yang memudahkan pembuatan fixture uji.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `LayerDependencyRule` berbasis refleksi Java untuk memeriksa bahwa kelas controller tidak memiliki field bertipe repository.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `BiFastContractCheck` untuk memvalidasi kelengkapan skema respons transfer BI-FAST.

---

## Ringkasan dan Referensi resmi

- **Piramida testing Spring Boot** menggabungkan test unit deterministik (`Clock`), test slice cepat, Testcontainers, contract test, dan ArchUnit.
- **Mutation testing (`pitest`)** memastikan asersi benar-benar menguji perilaku batas.
- Referensi resmi:
  - [Spring Boot Reference: Testing](https://docs.spring.io/spring-boot/reference/testing/index.html)
  - [Testcontainers for Java](https://java.testcontainers.org/)
  - [ArchUnit User Guide](https://www.archunit.org/userguide/html/000_Index.html)

---

## Checkpoint capstone

- [x] Suite uji `MockMvc`, `Clock` deterministik, validasi Luhn `BR-36`, contract test BI-FAST, dan aturan dependensi lapisan telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [30 · Caching](../30-caching/README.md) →
