# Modul 47 — Integrasi Layanan Indonesia di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 46 — Cloud Deployment & Operasi Production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · **Target:** Merancang integrasi e-Faktur/Coretax DJP via PJAP (simulasi lokal NPWP 16 digit, NITKU 22 digit, kode transaksi faktur pajak, dan kirim asinkron [Idempotent](../../../05-lampiran/glosarium.md#idempotency)), membangun mini-lab simulasi SATUSEHAT (FHIR R4 OAuth2 `client_credentials`, `Patient`, `Encounter`), serta merancang batch pembayaran supplier host-to-host berautentikasi [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256.

---

## e-Faktur / Coretax DJP via PJAP & Bank Host-to-Host (Simulasi Lokal)

Pada ERP **PT Jati Rekaan Furnitama**, faktur pajak tidak boleh memblokir posting invoice meskipun PJAP sedang lambat atau tidak tersedia:

1. **Validasi NPWP & NITKU:** Sebelum dikirim ke PJAP, sistem memvalidasi format **NPWP 16 digit** dan **NITKU 22 digit** (Nomor Identitas Tempat Kegiatan Usaha).
2. **Kode Transaksi Faktur Pajak & Pengiriman Asinkron:** Kode transaksi DJP (`01`–`09`) bergantung pada jenis penyerahan dan kondisi transaksi (bukan otomatis `04` untuk semua invoice PKP). Kode `04` khusus dipakai pada skenario penyerahan dengan **DPP Nilai Lain** (misalnya 11/12 dari harga jual dengan tarif 12% sehingga efektif 11% sesuai PMK 131/2024 pada kasus terkait), sedangkan kode lain seperti `01` mengikuti ketentuan penyerahan masing-masing. Pengiriman tetap dilakukan melalui outbox/background worker; bila PJAP menolak karena NITKU tidak valid, status faktur menjadi `Rejected` beserta alasannya dan dapat dikirim ulang memakai `SubmissionId` baru setelah diperbaiki.
3. **Bank Host-to-Host Supplier (HMAC-SHA256 & Idempotency):** SHA-256 biasa tanpa secret hanya mendeteksi korupsi acak—pihak yang mengubah payload tetap bisa menghitung ulang hash-nya. Untuk membuktikan keaslian pengirim sekaligus integritas, hitung **HMAC-SHA256** dengan shared secret (atau tanda tangan digital) atas payload yang dikanonisasi. Selain itu, server menyimpan fingerprint payload per `BatchId`: replay payload identik mengembalikan hasil pertama (`200`), sedangkan pemakaian `BatchId` yang sama untuk payload berbeda ditolak eksplisit dengan `409 Conflict` (selaras aturan idempotensi F05).

```mermaid
flowchart LR
    INV["Posting Invoice PKP"] --> OUT["Outbox Faktur Pajak (Kode 01-09)"]
    OUT --> PJAP["PJAP Simulator (Coretax)"]
    PJAP -->|Approved| OK["Faktur Terbit"]
    PJAP -->|Rejected: NITKU invalid| REJ["Perbaiki & Resubmit SubmissionId Baru"]
    AP["Utang Supplier"] --> H2H["Batch Host-to-Host + HMAC-SHA256"]
```

---

## Mini-Lab SATUSEHAT (FHIR R4 — Simulasi Lokal)

- **OAuth2 Client Credentials:** Aplikasi menukar `client_id` dan `client_secret` ke endpoint token untuk mendapatkan Bearer token berumur pendek sebelum memanggil resource FHIR.
- **Resource FHIR R4 (`Patient` vs `Encounter`):**
  - `Patient`: memetakan NIK ke `Patient.identifier` (`system: "https://fhir.kemkes.go.id/id/nik"`). Dalam FHIR, identifier bisnis berbeda dari logical resource ID (`Patient.id`) yang ditetapkan oleh server SATUSEHAT.
  - `Encounter`: `subject.reference` merujuk ke `Patient/{patientResourceId}` (hasil create/search server) atau memakai logical `Reference.identifier` — **jangan** menaruh NIK mentah sebagai ID resource di URL karena melanggar model referensi FHIR dan membocorkan PII ke access log maupun telemetry.

> [!IMPORTANT]
> **Di production:** Selalu kirim faktur pajak ke PJAP secara asinkron lewat outbox atau queue dengan retry eksponensial agar gangguan jaringan eksternal tidak menggagalkan transaksi penjualan di ERP. Simpan secret HMAC host-to-host di Secret Manager / Key Vault.

> [!WARNING]
> **Jebakan:** Menggunakan ulang `SubmissionId` atau `BatchId` yang sama setelah payload diubah karena penolakan `NITKU` atau koreksi nominal akan dianggap duplikat/konflik (`409`) oleh sistem PJAP atau bank dan menolak perbaikan Anda.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpIndo.slnx](kode/ErpIndo.slnx) adalah **simulasi lokal terisolasi** (tanpa memanggil API PJAP/SATUSEHAT/bank sungguhan):
- [Program.cs](kode/src/Belajar.IndoApi/Program.cs): Layanan `CoretaxPjapService` (validasi kode transaksi DJP `01`–`09`, NPWP 16 digit & NITKU 22 digit, callback `Rejected` dan resubmit `SubmissionId` baru), `SatusehatFhirService` (OAuth2 `client_credentials` simulasi, `Patient` dengan NIK di `identifier` + logical resource ID untuk `Encounter.subject.reference`), serta `HostToHostBatchService` (HMAC-SHA256 kanonik + deteksi konflik payload `409`).

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F01`, `M5-F02`) untuk pengiriman faktur pajak secara asinkron ke PJAP simulator, penanganan status `Rejected` dan kirim ulang dengan `SubmissionId` baru, serta batch pembayaran supplier ber-HMAC ke simulator bank host-to-host.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — Coretax NPWP & NITKU Validator:** Validasi NPWP 16 digit dan NITKU 22 digit sebelum faktur dikirim ke PJAP. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — PJAP Resubmit State Machine:** Tangani status `Rejected` dari PJAP dan izinkan pengiriman ulang dengan `SubmissionId` baru. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — SATUSEHAT FHIR Builder:** Bentuk resource FHIR R4 `Patient` (NIK di `identifier`) dan `Encounter` yang merujuk ke logical `Patient/{id}` (bukan NIK). (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Host-to-Host Batch HMAC & Conflict:** Hitung HMAC-SHA256 batch pembayaran supplier dan pastikan `BatchId` yang sama dengan payload berbeda mengembalikan `409`. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Referensi resmi

- [DJP — Kode Transaksi Faktur Pajak](https://www.pajak.go.id/id/artikel/kode-transaksi-faktur-pajak)
- [HL7 FHIR R4 — References](https://www.hl7.org/fhir/R4/references.html)
- [SATUSEHAT Kemenkes — Dokumentasi Platform](https://satusehat.kemkes.go.id/platform/docs/id/)
- [RFC 2104 — HMAC: Keyed-Hashing for Message Authentication](https://datatracker.ietf.org/doc/html/rfc2104)

---

## Checkpoint Capstone

- [x] Layanan Coretax PJAP asinkron (kode transaksi DJP, resubmit `SubmissionId`), mini-lab SATUSEHAT FHIR R4 (logical ID), dan batch host-to-host ber-HMAC + deteksi konflik `409` siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
