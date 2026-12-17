# Modul 47 — Integrasi Layanan Indonesia di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 46 — Cloud Deployment & Operasi Production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · **Target:** Mengintegrasikan e-Faktur/Coretax DJP via PJAP (simulasi NPWP 16 digit, NITKU 22 digit, dan kirim asinkron [Idempotent](../../../05-lampiran/glosarium.md#idempotency)), membangun mini-lab SATUSEHAT (FHIR R4 OAuth2 `client_credentials`, `Patient`, `Encounter`), serta merancang batch pembayaran supplier host-to-host berchecksum [HMAC](../../../05-lampiran/glosarium.md#hmac)/SHA-256.

---

## e-Faktur / Coretax DJP via PJAP & Bank Host-to-Host

Pada ERP PT Jati Rekaan Furnitama, faktur pajak tidak boleh memblokir posting invoice meskipun PJAP sedang lambat atau tidak tersedia:

1. **Validasi NPWP & NITKU:** Sebelum dikirim ke PJAP, sistem memvalidasi format **NPWP 16 digit** dan **NITKU 22 digit** (Nomor Identitas Tempat Kegiatan Usaha).
2. **Pengiriman Asinkron & Resubmission:** Invoice PKP yang di-posting menerbitkan faktur pajak berkode `04` melalui outbox/background worker. Bila PJAP menolak karena NITKU tidak valid, status faktur menjadi `Rejected` beserta alasannya dan dapat dikirim ulang memakai `SubmissionId` baru setelah diperbaiki.
3. **Bank Host-to-Host Supplier:** Pembayaran utang supplier dikumpulkan menjadi satu file/payload batch (`BatchId` idempotent) lengkap dengan checksum SHA-256 agar bank dapat memverifikasi integritas instruksi transfer.

```mermaid
flowchart LR
    INV["Posting Invoice PKP"] --> OUT["Outbox Faktur Pajak (Kode 04)"]
    OUT --> PJAP["PJAP Simulator (Coretax)"]
    PJAP -->|Approved| OK["Faktur Terbit"]
    PJAP -->|Rejected: NITKU invalid| REJ["Perbaiki & Resubmit SubmissionId Baru"]
    AP["Utang Supplier"] --> H2H["Batch Host-to-Host + SHA-256"]
```

---

## Mini-Lab SATUSEHAT (FHIR R4)

- **OAuth2 Client Credentials:** Aplikasi menukar `client_id` dan `client_secret` ke endpoint token untuk mendapatkan Bearer token berumur pendek sebelum memanggil resource FHIR.
- **Resource FHIR R4:**
  - `Patient`: memetakan NIK dan nama pasien ke format `identifier` standar Kemenkes.
  - `Encounter`: mencatat kunjungan (`in-progress` / `finished`) yang merujuk ke `Patient/{id}` dan organisasi faskes.

> [!IMPORTANT]
> **Di production:** Selalu kirim faktur pajak ke PJAP secara asinkron lewat outbox atau queue dengan retry eksponensial agar gangguan jaringan eksternal tidak menggagalkan transaksi penjualan di ERP.

> [!WARNING]
> **Jebakan:** Menggunakan ulang `SubmissionId` atau `BatchId` yang sama setelah payload diubah karena penolakan `NITKU` akan dianggap duplikat oleh sistem PJAP atau bank dan menolak perbaikan Anda.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpIndo.slnx](kode/ErpIndo.slnx) memodelkan integrasi layanan Indonesia:
- [Program.cs](kode/src/Belajar.IndoApi/Program.cs): Layanan `CoretaxPjapService` (validasi NPWP 16 digit & NITKU 22 digit, submit kode `04`, callback `Rejected` dan resubmit `SubmissionId` baru), `SatusehatFhirService` (OAuth2 `client_credentials`, resource `Patient` & `Encounter`), serta `HostToHostBatchService` (batch supplier + SHA-256 idempotent).

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F01`, `M5-F02`) untuk pengiriman faktur pajak berkode `04` secara asinkron ke PJAP simulator, penanganan status `Rejected` dan kirim ulang dengan `SubmissionId` baru, serta batch pembayaran supplier ke simulator bank host-to-host.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — Coretax NPWP & NITKU Validator:** Validasi NPWP 16 digit dan NITKU 22 digit sebelum faktur dikirim ke PJAP. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — PJAP Resubmit State Machine:** Tangani status `Rejected` dari PJAP dan izinkan pengiriman ulang dengan `SubmissionId` baru. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — SATUSEHAT FHIR Builder:** Bentuk payload OAuth2 `client_credentials` serta resource FHIR R4 `Patient` dan `Encounter`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Host-to-Host Batch Checksum:** Hitung checksum SHA-256 batch pembayaran supplier dan pastikan `BatchId` idempotent. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Layanan Coretax PJAP asinkron (kode `04`, resubmit `SubmissionId`), mini-lab SATUSEHAT FHIR R4, dan batch host-to-host siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
