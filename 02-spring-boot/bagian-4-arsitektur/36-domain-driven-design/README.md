# Modul 36 — Domain-Driven Design (DDD) di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 35 — Arsitektur Aplikasi](../35-arsitektur-aplikasi/README.md) · **Target:** Merancang [Value Object](../../../05-lampiran/glosarium.md#value-object), [Aggregate](../../../05-lampiran/glosarium.md#aggregate), [Domain Event](../../../05-lampiran/glosarium.md#domain-event), dan [Bounded Context](../../../05-lampiran/glosarium.md#bounded-context) Bank Kenari tanpa jatuh ke [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model).

---

## Mengapa Service Raksasa dan Entity Pasif Cepat Rapuh?

Pada sistem perbankan awal, `AccountEntity` sering kali hanya berisi field `balance`, getter, dan `setBalance(...)` publik, sementara seluruh aturan bisnis seperti batas penarikan harian (`BR-08`), validasi nomor rekening Luhn (`BR-36`), dan larangan saldo negatif (`BR-04`) menumpuk di satu `AccountService`. Pola ini disebut [Anemic Domain Model](../../../05-lampiran/glosarium.md#anemic-domain-model): entity menjadi kantong data pasif dan service menjadi skrip prosedural raksasa. Begitu ada fitur baru—misalnya debit dari transfer, debit dari ATM ISO 8583, atau koreksi teller—developer lain bisa saja memanggil `account.setBalance(...)` langsung tanpa memeriksa [invariant](../../../05-lampiran/glosarium.md#invariant).

[Domain-Driven Design (DDD)](../../../05-lampiran/glosarium.md#ddd) memindahkan aturan bisnis kembali ke model domain yang kaya perilaku, menyamakan kosakata kode dengan istilah bank ([Ubiquitous Language](../../../05-lampiran/glosarium.md#ubiquitous-language)), serta membatasi model per konteks bisnis ([Bounded Context](../../../05-lampiran/glosarium.md#bounded-context)).

---

## Ubiquitous Language & Bounded Context Bank Kenari

Di Bank Kenari, istilah **"Customer"** di tim onboarding KYC berbeda maknanya dengan **"Account Holder"** di tim core ledger atau **"Counterparty"** di tim payment gateway. Memaksa satu class `Customer` raksasa untuk semua tim akan menciptakan ketergantungan silang yang rumit.

```mermaid
flowchart LR
    KYC["Context: Customer & KYC"] -- "CustomerVerifiedEvent" --> LEDGER["Context: Account & Ledger"]
    LEDGER -- "DebitPostedEvent" --> AUDIT["Context: Audit & Compliance"]
    PG["Context: Payment Gateway (ISO 8583 / SNAP)"] -- "ACL Translator" --> LEDGER
```

Pemetaan hubungan antarkonteks ini disebut [Context Map](../../../05-lampiran/glosarium.md#context-map). Konteks eksternal seperti Payment Gateway masuk ke Core Ledger melalui Anti-Corruption Layer agar istilah ISO 8583 (`DE4`, `DE102`) tidak mencemari kosakata domain inti.

---

## Entity vs Value Object vs Aggregate

1. **[Value Object](../../../05-lampiran/glosarium.md#value-object):** Tidak punya identitas unik, bersifat immutable, dan kesetaraannya ditentukan oleh nilai. Contoh di Bank Kenari: `Money` (nominal rupiah dalam `BigDecimal` + mata uang `IDR`) dan `AccountNumber` (10 digit yang wajib lolos checksum Luhn `BR-36`). Dengan Java `record`, validasi diletakkan di compact constructor sehingga objek invalid tidak pernah bisa lahir.
2. **[Entity](../../../05-lampiran/glosarium.md#entity):** Memiliki identitas yang bertahan sepanjang siklus hidup (misalnya `AccountId`), meskipun atributnya berubah.
3. **[Aggregate](../../../05-lampiran/glosarium.md#aggregate):** Gugus entity dan value object yang dijaga konsistensinya oleh satu Aggregate Root. Semua perubahan status harus melewati method bisnis di Aggregate Root—bukan setter publik.

> [!IMPORTANT]
> **Di production:** Jangan pernah mengekspos `setBalance(BigDecimal)` atau `getEntries().add(...)` dari Aggregate Root. `AccountAggregate` hanya menyediakan `debit(...)` dan `credit(...)`, sedangkan `JournalEntryAggregate` hanya menerima entri mutasi melalui factory atau method yang memverifikasi total debit sama dengan total credit (`BR-02`).

> [!WARNING]
> **Jebakan:** Mengaitkan antar-aggregate menggunakan referensi objek JPA langsung (`@ManyToOne AccountAggregate`) membuat batas transaksi membesar dan memicu lock contention di database. Referensikan aggregate lain cukup lewat ID (`AccountId`) dan koordinasikan reaksi lintas-aggregate lewat [Domain Event](../../../05-lampiran/glosarium.md#domain-event).

---

## Contoh Kode & Uji Lokal

Implementasi lengkap tersedia di [kode/bank-ddd](kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingAggregates.java) dengan tiga komponen utama:
- [BankingValueObjects.java](kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingValueObjects.java): `Money` (menolak nilai negatif atau mata uang null) dan `AccountNumber` (validasi panjang 10 digit + algoritma Luhn `BR-36`, seperti `9010000017`).
- [BankingAggregates.java](kode/bank-ddd/src/main/java/com/example/belajar/ddd/BankingAggregates.java): `AccountAggregate` (`debit`/`credit` dengan proteksi saldo `BR-04` dan limit harian `BR-08`), `JournalEntryAggregate` (menjamin keseimbangan debit-credit), serta `DebitPostedEvent` yang di-publish setelah mutasi sukses.
- [DddController.java](kode/bank-ddd/src/main/java/com/example/belajar/ddd/DddController.java): Endpoint `/api/ddd/accounts/{accountNumber}/debit` yang mengembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) saat invariant dilanggar.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), pola di modul ini diterapkan langsung pada `AccountAggregate` (`debit()` dan `credit()` tanpa setter publik) serta `JournalEntryAggregate` yang menjamin pembukuan berpasangan selalu seimbang sebelum transaksi di-commit.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Value Object Money Immutable:** Bangun `Money` (`BigDecimal amount`, `String currency`) yang menolak mata uang berbeda saat operasi `add`/`subtract` dan menolak hasil negatif. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Value Object Nomor Rekening Luhn:** Buat `AccountNumber` yang memvalidasi tepat 10 digit angka dan lolos checksum Luhn (`9010000017` valid, `9010000018` ditolak). (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Proteksi Invariant AccountAggregate:** Implementasikan `debit()` yang mengecek saldo mencukupi (`BR-04`) dan akumulasi penarikan harian maksimal Rp 10.000.000 (`BR-08`), serta menerbitkan event domain. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Factory JournalEntry Seimbang:** Buat `JournalEntry.balanced(...)` yang menolak pembuatan jurnal jika total debit tidak sama dengan total credit atau jumlah baris kurang dari 2. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checklist Pemahaman & Kesiapan

- [ ] Saya bisa membedakan Value Object, Entity, dan Aggregate Root beserta alasan melarang setter publik.
- [ ] Saya bisa memodelkan `Money` dan `AccountNumber` (Luhn) sebagai Java `record` yang memvalidasi invariant saat konstruksi.
- [ ] Saya bisa menjaga invariant `AccountAggregate` (`BR-04`, `BR-08`) dan `JournalEntryAggregate` tanpa Anemic Domain Model.
- [ ] Saya sudah menjalankan `kode/uji.ps1` dan keempat latihan lulus dengan `java -ea`.

**Langkah selanjutnya:** [Modul 37 — Modular Monolith & Spring Modulith](../37-modular-monolith/README.md)
