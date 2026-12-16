# Modul 35 · Arsitektur aplikasi

> **Track:** Spring Boot (Java) · **Bagian IV:** Arsitektur · **Estimasi:** ±6 jam · **Prasyarat:** Modul 17–25 (Fondasi Spring Boot)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Membandingkan Layered Architecture, [Clean Architecture](../../../05-lampiran/glosarium.md#clean-architecture), [Hexagonal Architecture](../../../05-lampiran/glosarium.md#hexagonal-architecture) (Ports & Adapters), dan [Vertical Slice](../../../05-lampiran/glosarium.md#vertical-slice) untuk sistem core banking.
2. Menerapkan prinsip [SOLID](../../../05-lampiran/glosarium.md#solid) (Dependency Inversion) agar use case domain inti bebas dari ketergantungan Spring MVC, JPA, atau format protokol eksternal.
3. Membangun [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer) (ACL) untuk menerjemahkan pesan ATM ISO 8583 (`MTI 0200`, `DE3`, `DE4`, `DE102`) dan Payment Gateway (SNAP BI / BI-FAST) menjadi command domain murni seperti `WithdrawCash`.
4. Mendokumentasikan keputusan arsitektur secara ringkas lewat Architecture Decision Record ([ADR](../../../05-lampiran/glosarium.md#adr)).

---

## Konsep

### 1. Hexagonal Architecture & Anti-Corruption Layer (ACL)

```mermaid
flowchart LR
    ATM["Adapter ISO 8583 (MTI 0200)"] -->|"ACL: terjemah ke WithdrawCommand"| UC["WithdrawCashUseCase (Core Domain)"]
    REST["Adapter REST Controller"] --> UC
    UC --> PORT["LedgerAccountPort (Outbound Port)"]
    PORT -.->|"Implementasi JPA / In-Memory"| DB["Storage Rekening"]
```

- **Kenapa domain tidak boleh mengenal ISO 8583 atau SNAP?** Protokol ATM memakai bitmap dan field seperti `DE3=011000` (tarik tunai) serta nominal 12 digit tanpa desimal (`DE4=000000500000`), sedangkan Open API SNAP memakai kode respons 7 digit (`2001700`). Adapter ACL di pinggir sistem menerjemahkan format tersebut ke command domain `WithdrawCash` sehingga logika saldo inti tetap bersih.
- **Vertical Slice vs Hexagonal:** gunakan Hexagonal untuk adapter channel (`payment-gateway`, `atm-adapter`) dan modul inti posting; gunakan Vertical Slice untuk endpoint laporan/parameter sederhana.

### 2. Dependency Inversion & ADR

Use case inti hanya bergantung pada port abstrak (`LedgerAccountPort`), bukan kelas repository JPA konkret. Keputusan ini dicatat di ADR agar tim konsisten saat menambah channel baru.

> [!IMPORTANT]
> **Di production:** Tempatkan seluruh DTO eksternal (`Iso8583Frame`, `SnapTransferRequest`) di package adapter dan konversikan segera ke command domain di batas ACL.

> [!WARNING]
> **Jebakan:** Menyebarkan kode MTI `0200` atau `DE39=51` ke dalam service domain membuat aturan saldo (`BR-08`) terikat mati pada protokol ATM dan sulit dipakai ulang untuk channel teller maupun mobile.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-arch`) yang mengimplementasikan:

- `PostingPorts`: kontrak outbound port `LedgerAccountPort`, implementasi `InMemoryLedgerPort`, serta `Iso8583AtmAclAdapter` yang menerjemahkan frame ISO 8583 (`MTI 0200`, `DE3=011000`, `DE4`, `DE102`) menjadi command domain `WithdrawCommand` dan memetakan hasil domain kembali ke kode respons ISO (`00` sukses, `51` saldo tidak cukup).
- `WithdrawCashUseCase`: use case murni tanpa anotasi Spring Web/JPA yang menegakkan saldo minimum Rp50.000 (`BR-08`).
- `ArchController` & `BankArchApplicationTests`: menguji use case murni tanpa Spring context serta endpoint `POST /api/v1/arch/atm-acl/withdraw` via `MockMvc`.

```powershell
cd kode\bank-arch
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Pisahkan model domain dari model persistence/transport:** hindari memakai `@Entity` JPA langsung sebagai payload API.
- **Uji use case inti dengan unit test murni (< 10 ms)** memakai fake port tanpa menyalakan Spring context.
- **Catat pemetaan error domain -> kode channel (ISO DE39 / SNAP 7-digit) di satu tabel/mapper teruji.**

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menaruh parsing `DE3`/`DE4` ISO 8583 di dalam service transaksi inti | Domain inti tercemar protokol ATM | Isolasi parsing di `Iso8583AtmAclAdapter` |
| Mengembalikan entitas JPA langsung dari controller | Perubahan kolom DB memecahkan kontrak API | Gunakan DTO respons terpisah di layer adapter |
| Membuat use case mengimpor `HttpServletRequest` | Tidak bisa dipakai ulang dari channel non-HTTP (ATM/Kafka) | Terima command object murni di use case |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, mesin ATM mengirim pesan ISO 8583 `0200` ke adapter jPOS. Adapter ACL menerjemahkan `DE102=9010000017` dan `DE4=000000200000` menjadi `WithdrawCash(9010000017, 200000.00)`. Jika saldo kurang, domain mengembalikan error bisnis lalu ACL memetakannya menjadi `DE39=51` tanpa domain perlu tahu arti `DE39`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `HexagonalWithdrawUseCase` memakai fake port tanpa Spring/HTTP.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `Iso8583AclMapper` untuk menerjemahkan `DE4` (12 digit string) dan `DE3=011000` ke `WithdrawCommand`.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `SnapStatusMapper` yang memetakan hasil domain (`OK`, `INSUFFICIENT_FUNDS`, `DUPLICATE`) ke kode SNAP 7 digit (`2001700`, `4031714`, `4091700`).
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `AdrStyleRegistry` untuk memverifikasi gaya arsitektur tiap bounded context Bank Kenari.

---

## Ringkasan dan Referensi resmi

- **Hexagonal Architecture (Ports & Adapters)** menjaga logika perbankan inti independen dari channel dan storage.
- **Anti-Corruption Layer (ACL)** menerjemahkan protokol ISO 8583 dan SNAP tanpa membocorkan detail eksternal ke domain.
- Referensi resmi:
  - [Spring Framework Reference: Core Technologies](https://docs.spring.io/spring-framework/reference/core.html)
  - [Alistair Cockburn: Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/)

---

## Checkpoint capstone

- [ ] Pemisahan port/adapter dan Anti-Corruption Layer untuk channel ATM ISO 8583 / Payment Gateway siap diterapkan pada [Capstone Mini Core Banking Milestone M3](../../capstone-core-banking/README.md).

---

← [34 · File, dokumen & notifikasi](../../bagian-3-production-ready/34-file-dokumen-dan-notifikasi/README.md) · [Bagian IV](../README.md) · [Silabus](../../../SILABUS.md) · [36 · Domain-Driven Design (DDD)](../36-domain-driven-design/README.md) →
