# Modul 37 — Modular Monolith & Spring Modulith

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 36 — Domain-Driven Design](../36-domain-driven-design/README.md) · **Target:** Membangun [Modular Monolith](../../../05-lampiran/glosarium.md#modular-monolith) Bank Kenari dengan [Package by Feature](../../../05-lampiran/glosarium.md#package-by-feature), enkapsulasi package `internal`, komunikasi berbasis [Domain Event](../../../05-lampiran/glosarium.md#domain-event), dan pencegahan [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency).

---

## Mengapa Monolith Tradisional Berubah Menjadi Big Ball of Mud?

Pada [Monolith](../../../05-lampiran/glosarium.md#monolith) berlapis klasik (`controller/`, `service/`, `repository/`), seluruh fitur aplikasi saling mengimpor repository satu sama lain. Modul `transaction` bisa langsung memanggil `AccountRepository.save(...)`, modul `batch` memanggil helper internal `audit`, dan pada akhirnya semua fitur terikat erat sehingga mustahil diuji atau dipisah secara bertahap.

[Modular Monolith](../../../05-lampiran/glosarium.md#modular-monolith) mempertahankan satu unit deployment yang sederhana, tetapi memecah struktur kode berdasarkan kapabilitas bisnis ([Package by Feature](../../../05-lampiran/glosarium.md#package-by-feature)) dan menegakkan batas modul secara otomatis di waktu kompilasi atau test.

---

## Struktur Modul Bank Kenari & Aturan Enkapsulasi

```mermaid
flowchart LR
    TX["Modul: transaction"] --> API["account.AccountPublicApi (Publik)"]
    API --> INT["account.internal.AccountLedgerStore (Tersembunyi)"]
    TX -. "DILARANG akses langsung" .-> INT
    TX -- "TransferCompletedEvent" --> AUDIT["Modul: audit"]
```

Dalam konvensi Spring Modulith:
1. **Root package modul** (misalnya `com.example.belajar.modulith.account` dan `com.example.belajar.modulith.transaction`) mendefinisikan batas modul tingkat pertama.
2. **Public API modul** berada tepat di root package modul (`account.AccountPublicApi`) atau diekspos secara eksplisit.
3. **Sub-package `internal`** (`account.internal.*`) bersifat privat bagi modul tersebut. Modul `transaction` dilarang keras mengakses class di `account.internal`.
4. **Komunikasi asinkron / longgar** antarmoodul memakai Spring `ApplicationEventPublisher` atau [Domain Event](../../../05-lampiran/glosarium.md#domain-event) untuk mencegah [Circular Dependency](../../../05-lampiran/glosarium.md#circular-dependency).

> [!IMPORTANT]
> **Di production:** Gunakan `ApplicationModules.of(Application.class).verify()` pada test unit CI (atau `ModuleBoundaryVerifier`) agar pelanggaran impor lintas package `internal` dan ketergantungan siklik langsung menggagalkan build sebelum code review.

> [!WARNING]
> **Jebakan:** Membuat modul `shared` yang penuh dengan entity JPA atau business logic justru menciptakan jalur belakang baru yang menghubungkan semua modul. Jaga package `shared` hanya untuk tipe dasar yang netral (misalnya `Money`, `AccountNumber`, atau event kontrak).

---

## Contoh Kode & Uji Lokal

Implementasi di [kode/bank-modulith](kode/bank-modulith/src/main/java/com/example/belajar/modulith/account/AccountPublicApi.java) mempraktikkan pemisahan modul `account` dan `transaction`:
- [AccountLedgerStore.java](kode/bank-modulith/src/main/java/com/example/belajar/modulith/account/internal/AccountLedgerStore.java): Penyimpanan saldo internal di `account.internal` (package-private/terisolasi).
- [AccountPublicApi.java](kode/bank-modulith/src/main/java/com/example/belajar/modulith/account/AccountPublicApi.java): Satu-satunya pintu masuk resmi modul `account` yang diekspos ke modul lain.
- [TransactionModuleService.java](kode/bank-modulith/src/main/java/com/example/belajar/modulith/transaction/TransactionModuleService.java): Modul `transaction` yang hanya bergantung pada `AccountPublicApi` dan menerbitkan event `TransferPostedEvent`.
- [ModuleBoundaryVerifier.java](kode/bank-modulith/src/main/java/com/example/belajar/modulith/ModuleBoundaryVerifier.java): Verifikator batas modul yang memeriksa pelanggaran akses `*.internal.*` serta siklus ketergantungan antar-modul.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), seluruh sistem Bank Kenari diorganisasikan menjadi 8 modul Spring Modulith: `customer`, `account`, `transaction`, `approval`, `audit`, `paymentgateway`, `batch`, dan `shared`, lengkap dengan verifikasi batas modul dan Event Publication Registry.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Detector Akses Package `internal`:** Tulis validator yang memeriksa daftar dependensi class dan menolak jika modul luar mengimpor sub-package `internal` modul lain. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Event Publication Registry In-Memory:** Simulasikan outbox/publication registry yang mencatat status event (`PENDING` -> `COMPLETED`) agar event lintas modul tidak hilang saat crash. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Deteksi Circular Dependency:** Buat pemeriksa graf dependensi berarah (DFS cycle detection) yang menolak konfigurasi modul jika ditemukan siklus `A -> B -> A`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Facade Public API Modul:** Rancang facade modul `account` yang hanya mengekspos operasi bisnis `debitIfSufficient` tanpa membocorkan struktur tabel internalnya. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checklist Pemahaman & Kesiapan

- [ ] Saya bisa menyusun struktur package per fitur bisnis dibandingkan per layer teknis.
- [ ] Saya memahami aturan enkapsulasi `internal` dan cara mencegah circular dependency antar-modul.
- [ ] Saya bisa menghubungkan dua modul menggunakan Public API dan Domain Event.
- [ ] Saya sudah menjalankan `kode/uji.ps1` dan keempat latihan lulus dengan `java -ea`.

**Langkah selanjutnya:** [Modul 38 — CQRS & Event Sourcing](../38-cqrs-dan-event-sourcing/README.md)
