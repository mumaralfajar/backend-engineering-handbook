# Modul 38 — CQRS & Event Sourcing di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 37 — Modular Monolith](../37-modular-monolith/README.md) · **Target:** Memisahkan jalur penulisan dan pembacaan ([CQRS](../../../05-lampiran/glosarium.md#cqrs)) dengan [Read Model](../../../05-lampiran/glosarium.md#read-model) mutasi rekening Bank Kenari, serta memahami kapan menggunakan dan kapan menolak [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing).

---

## Mengapa Satu Model Data Sulit Melayani Write dan Read Sekaligus?

Di Bank Kenari, jalur **write** (posting debit/credit dan validasi `BR-04`/`BR-08`) membutuhkan struktur ternormalisasi dengan kunci baris yang ketat agar saldo selalu konsisten. Sebaliknya, jalur **read** (tampilan mutasi rekening `account_statement_view` beserta ringkasan harian dan nama nasabah) membutuhkan pembacaan cepat tanpa join berat ke lima tabel sekaligus.

[CQRS (Command Query Responsibility Segregation)](../../../05-lampiran/glosarium.md#cqrs) memisahkan model pemrosesan command (mengubah state) dari model pemrosesan query (membaca [Read Model](../../../05-lampiran/glosarium.md#read-model)).

```mermaid
flowchart LR
    CMD["Command: PostDebitCommand"] --> WRITE["Write Model: AccountAggregate"]
    WRITE -- "DebitPostedEvent" --> PROJ["Projector: StatementProjector"]
    PROJ --> READ["Read Model: account_statement_view"]
    QRY["Query: GET /statements"] --> READ
```

---

## CQRS Ringan vs Event Sourcing Penuh

Sering kali CQRS disamakan dengan [Event Sourcing](../../../05-lampiran/glosarium.md#event-sourcing), padahal keduanya dapat diterapkan terpisah:
1. **CQRS tanpa Event Sourcing (dipilih Bank Kenari untuk saldo inti):** Write model tetap menyimpan saldo terbaru di tabel `accounts` sebagai [Source of Truth](../../../05-lampiran/glosarium.md#source-of-truth), lalu menerbitkan [Domain Event](../../../05-lampiran/glosarium.md#domain-event) untuk memperbarui read model `account_statement_view`.
2. **Event Sourcing penuh:** State aggregate tidak disimpan langsung; hanya urutan event (`AccountOpened`, `AccountDebited`, `AccountCredited`) yang di-append ke event store. Untuk membaca saldo saat ini, sistem memutar ulang event (replay) atau memakai [Snapshot](../../../05-lampiran/glosarium.md#snapshot) berkala.

> [!IMPORTANT]
> **Di production:** Untuk core banking saldo real-time, Bank Kenari memilih **CQRS tanpa Event Sourcing penuh pada saldo** (tercatat di ADR Capstone) karena pengecekan saldo `SELECT ... FOR UPDATE` atau optimistic locking langsung pada baris saldo jauh lebih sederhana untuk rekonsiliasi harian dibandingkan replay jutaan event.

> [!WARNING]
> **Jebakan:** Jika proyeksi read model dijalankan asinkron, aplikasi menghadapi [Eventual Consistency](../../../05-lampiran/glosarium.md#eventual-consistency): sesaat setelah transfer berhasil, halaman mutasi mungkin belum menampilkan baris terbaru selama beberapa milidetik. Pastikan UI atau client menangani jeda sinkronisasi tersebut dengan tepat.

---

## Contoh Kode & Uji Lokal

Implementasi di [kode/bank-cqrs](kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/StatementCqrsService.java) memisahkan command handler dan read model proyeksi:
- [StatementCqrsService.java](kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/StatementCqrsService.java): Command side (`postMutation`) memvalidasi saldo dan menyimpan saldo terkini, lalu mengirim `AccountMutationEvent` ke listener yang memproyeksikan entri ke read model `StatementEntry`.
- [CqrsController.java](kode/bank-cqrs/src/main/java/com/example/belajar/cqrs/CqrsController.java): Endpoint command `POST /api/cqrs/mutations` dan endpoint query `GET /api/cqrs/statements/{accountNumber}`.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Core Banking](../../capstone-core-banking/README.md), pola CQRS dipakai untuk membangun `account_statement_view` dari event mutasi transaksi, sementara keputusan arsitektur (ADR) menjelaskan mengapa saldo inti tetap memakai write model relasional dan bukan Event Sourcing penuh.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan Java single-file launcher (`java -ea <NamaFile>.java`):

1. **Latihan 1 — Proyektor Read Model Mutasi:** Bangun proyektor yang menerima `AccountCredited`/`AccountDebited` event dan menyusun daftar mutasi lengkap dengan running balance. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Pemisahan Command & Query Handler:** Pisahkan interface/handler command yang hanya mengembalikan ID/status dari query handler yang membaca read model tanpa mengubah state. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Event Store Replay Saldo:** Simulasikan Event Sourcing sederhana dengan `List<DomainEvent>` dan hitung saldo akhir lewat replay berurutan. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Rehidrasi dengan Snapshot:** Optimalkan replay Event Store menggunakan [Snapshot](../../../05-lampiran/glosarium.md#snapshot) pada versi tertentu sehingga hanya event setelah versi snapshot yang diputar ulang. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checklist Pemahaman & Kesiapan

- [ ] Saya bisa menjelaskan perbedaan CQRS dan Event Sourcing serta kapan tidak perlu memakai Event Sourcing penuh.
- [ ] Saya bisa memisahkan write model dan read model dengan proyeksi berbasis Domain Event.
- [ ] Saya memahami implikasi eventual consistency dan mekanisme snapshot saat replay event.
- [ ] Saya sudah menjalankan `kode/uji.ps1` dan keempat latihan lulus dengan `java -ea`.

**Langkah selanjutnya:** [Modul 39 — Microservices](../39-microservices/README.md)
