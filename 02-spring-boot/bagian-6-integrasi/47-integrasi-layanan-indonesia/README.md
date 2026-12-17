# Modul 47 — Integrasi Layanan Indonesia di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 46 — Cloud Deployment & Operasi Production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · **Target:** Mengimplementasikan Open API ala [SNAP BI](../../../05-lampiran/glosarium.md#istilah-domain-dan-regulasi-indonesia) (access token B2B asimetris, [HMAC](../../../05-lampiran/glosarium.md#hmac) simetris, serta [Idempotency](../../../05-lampiran/glosarium.md#idempotency) `X-EXTERNAL-ID`), membangun payload QRIS EMVCo TLV dengan CRC-16/CCITT-FALSE, dan mensimulasikan transfer BI-FAST.

---

## SNAP BI: Signature Asimetris B2B, Simetris Transaksi, & Kode Respons

Integrasi antar-bank dan fintech di Indonesia mengacu pada **SNAP** (Standar Nasional Open API Pembayaran). Pada Core Banking Bank Kenari, alur otentikasi dan transaksi mencakup:

1. **Access Token B2B (`POST /v1.0/access-token/b2b`):**
   - Mitra mengirim header `X-CLIENT-KEY`, `X-TIMESTAMP` (format ISO-8601), dan `X-SIGNATURE` yang dihitung memakai `SHA256withRSA` atas string `clientKey + "|" + X-TIMESTAMP`.
   - Server memverifikasi signature dengan public key mitra dan memeriksa selisih `X-TIMESTAMP` terhadap waktu server tidak melebihi **5 menit** (mencegah replay attack) sebelum menerbitkan token berumur 900 detik.
2. **Signature Simetris Transaksi:**
   - String-to-sign: `HTTPMethod + ":" + RelativeUrl + ":" + AccessToken + ":" + Lowercase(Hex(SHA-256(MinifiedBody))) + ":" + X-TIMESTAMP`.
   - Dihitung dengan `HMAC-SHA512` memakai `clientSecret` dan dibandingkan secara constant-time (`MessageDigest.isEqual`).
3. **Idempotency `X-EXTERNAL-ID` & Kode Respons 7 Digit:**
   - `X-EXTERNAL-ID` wajib unik per mitra per hari kalender bisnis; duplikat pada hari yang sama ditolak dengan HTTP 409 (`4091701`).
   - Format kode respons 7 digit menggabungkan HTTP status (3 digit) + service code (2 digit) + case code (2 digit), misalnya `2001700` (sukses transfer) atau `4017300` (unauthorized token).

```mermaid
flowchart LR
    MIT["Mitra Fintech"] -->|SHA256withRSA| TOK["POST /v1.0/access-token/b2b"]
    TOK -->|Token 900s| TX["POST /v1.0/transfer-intrabank"]
    TX --> SIG["HMAC-SHA512 + SHA-256 Body"]
    SIG --> EXT["Cek X-EXTERNAL-ID Harian"]
    EXT --> CORE["Core Transfer / BI-FAST"]
```

---

## QRIS EMVCo TLV (CRC-16) & Simulasi BI-FAST

- **QRIS MPM (Merchant Presented Mode):** Payload disusun sebagai rangkaian **Tag-Length-Value (TLV)** dua digit tag dan dua digit panjang karakter:
  - Tag `01`: `11` untuk QR statis atau `12` untuk QR dinamis (satu tagihan satu nominal).
  - Tag `54`: nominal transaksi (misalnya `"25000"`).
  - Tag `63`: 4 karakter heksadesimal **CRC-16/CCITT-FALSE** (polynomial `0x1021`, nilai awal `0xFFFF`) yang dihitung atas seluruh string payload termasuk `"6304"`.
- **Kedaluwarsa & Anti-Bayar-Ganda:** Invoice QRIS dinamis memiliki masa berlaku (default 15 menit) dan hanya dapat dibayar satu kali secara atomik.
- **BI-FAST:** Transfer antar-bank memakai `X-EXTERNAL-ID` yang sama saat retry sehingga bila terjadi timeout jaringan, status inquiry mengembalikan hasil transaksi tanpa mengirim dana dua kali.

> [!IMPORTANT]
> **Di production:** Selalu validasi selisih `X-TIMESTAMP` dengan toleransi maksimal ±5 menit dan hitung SHA-256 atas raw request body persis sebelum di-parse atau di-reformat oleh serializer JSON.

> [!WARNING]
> **Jebakan:** Menghitung SHA-256 dari JSON yang di-serialize ulang dengan urutan field berbeda atau spasi tambahan akan membuat verifikasi `X-SIGNATURE` simetris mitra selalu gagal dengan HTTP 401.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-indo](kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java) memodelkan layanan integrasi Indonesia:
- [IndoPaymentService.java](kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentService.java) & [IndoPaymentController.java](kode/bank-indo/src/main/java/com/example/belajar/IndoPaymentController.java): Verifikator token B2B `SHA256withRSA` + toleransi timestamp, verifikator `HMAC-SHA512` simetris constant-time, registry `X-EXTERNAL-ID` harian, generator/validator QRIS EMVCo TLV + CRC-16/CCITT-FALSE, dan simulasi transfer BI-FAST.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk token B2B SNAP BI (toleransi 5 menit, token 900s), signature simetris HMAC-SHA512, penolakan duplikat `X-EXTERNAL-ID` (`409`), serta QRIS MPM dinamis dengan tag `01=12`, `54`, dan validasi CRC-16 tag `63`.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — SNAP Asymmetric Token:** Verifikasi signature `SHA256withRSA` atas `clientKey|X-TIMESTAMP` dan tolak selisih waktu > 5 menit. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — SNAP Symmetric HMAC:** Hitung string-to-sign dengan SHA-256 minified body dan bandingkan `HMAC-SHA512` via `MessageDigest.isEqual`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — QRIS EMVCo CRC-16:** Bangun payload TLV QRIS dinamis (`01=12`, `54`) beserta checksum CRC-16/CCITT-FALSE di tag `63`. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SNAP External ID Registry:** Tegakkan keunikan `X-EXTERNAL-ID` per `(partnerId, businessDate)` dan kembalikan kode respons 7 digit (`2001700` vs `4091701`). (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Verifikator SNAP BI asimetris/simetris, registry `X-EXTERNAL-ID`, generator QRIS CRC-16, dan simulasi BI-FAST siap diterapkan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

## Referensi resmi

- [ASPI — Standar Nasional Open API Pembayaran (SNAP BI)](https://apidevportal.aspi-indonesia.or.id/)
- [Bank Indonesia — Sistem Pembayaran, QRIS & BI-FAST](https://www.bi.go.id/id/fungsi-utama/sistem-pembayaran/default.aspx)
- [EMVCo — QR Code Specification](https://www.emvco.com/emv-technologies/qr-codes/)

---

← [46 · Cloud deployment & operasi production](../../bagian-5-devops/46-cloud-deployment-dan-operasi-production/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [48 · Integrasi & modernisasi legacy](../48-integrasi-dan-modernisasi-legacy/README.md) →
