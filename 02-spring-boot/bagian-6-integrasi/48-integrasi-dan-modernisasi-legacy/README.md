# Modul 48 — Integrasi & Modernisasi Legacy di Spring Boot

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 47 — Integrasi Layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · **Target:** Mengintegrasikan channel ATM/EDC berbasis ISO 8583 (jPOS), layanan SOAP dengan Spring Web Services, rekonsiliasi file batch SFTP dengan Spring Integration, serta membungkus sistem lama memakai pola [Strangler Fig](../../../05-lampiran/glosarium.md#strangler-fig) dan [Anti-Corruption Layer](../../../05-lampiran/glosarium.md#anti-corruption-layer).

---

## ISO 8583 (jPOS), SOAP, & File Batch SFTP

Di perbankan Indonesia, integrasi dengan switching ATM/EDC, sistem core lama, dan file settlement harian masih mengandalkan tiga protokol klasik:

1. **ISO 8583 (jPOS) untuk ATM/EDC:**
   - **MTI (Message Type Indicator):** `0200` (Financial Request), `0210` (Financial Response), `0420` (Reversal Advice saat timeout), dan `0430` (Reversal Response).
   - **Bitmap & Data Element (DE):** `DE2` (PAN kartu, wajib di-mask di log), `DE3` (Processing Code: `011000` tarik tunai, `311000` cek saldo), `DE4` (nominal 12 digit), `DE11` (STAN), `DE37` (RRN), `DE39` (Response Code: `00` sukses, `51` saldo tidak cukup, `55` PIN salah, `61` melebihi limit tarik), dan `DE52` (PIN block).
2. **SOAP dengan Spring Web Services:**
   - Memakai pendekatan contract-first (XSD/WSDL) untuk melayani endpoint inquiry saldo bagi aplikasi cabang atau sistem internal lama yang belum mendukung REST JSON.
3. **File Batch via SFTP (Spring Integration):**
   - Mengambil file CSV settlement harian dari simulator BI-FAST/switching secara terjadwal, lalu mencocokkan nominal dan referensi terhadap subledger internal secara idempotent (`Idempotency` terjaga walau file diproses ulang).

```mermaid
flowchart LR
    ATM["ATM / EDC (ISO 8583)"] --> ACL["Anti-Corruption Layer"]
    SOAP["Sistem Cabang (SOAP XML)"] --> ACL
    SFTP["File CSV SFTP (Spring Integration)"] --> ACL
    ACL --> STR["Strangler Fig Router"]
    STR --> CORE["Domain Core Banking"]
```

---

## Strangler Fig & Anti-Corruption Layer (ACL)

- **Anti-Corruption Layer:** Semua format lama—kode `DE39` dua digit, XML namespace SOAP, hingga baris CSV fixed-width—diterjemahkan di lapisan tepi menjadi command dan DTO domain yang bersih, sehingga entitas `Account` dan `JournalEntry` tidak pernah tercemar oleh detail protokol legacy.
- **Strangler Fig per Cabang:** Fitur baru di-routing ke Core Banking Spring Boot secara bertahap per kode cabang (feature flag), sementara cabang lain masih dilayani sistem lama sampai parity check terverifikasi.

> [!IMPORTANT]
> **Di production:** Jangan pernah mencatat `DE52` (PIN block) atau nomor kartu penuh `DE2` (PAN) ke log aplikasi maupun trace OpenTelemetry. Selalu lakukan masking PAN (`6 digit awal + ****** + 4 digit akhir`) dan redaksi total PIN block sebelum logging.

> [!WARNING]
> **Jebakan:** Mengabaikan pesan reversal `0420` setelah ATM mengalami timeout akan membuat saldo nasabah terdebet padahal uang tunai tidak keluar dari mesin ATM. Reversal `0420` wajib idempotent berdasarkan STAN/RRN.

---

## Contoh Kode & Uji Lokal

Proyek [kode/bank-legacy](kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java) memodelkan integrasi legacy perbankan:
- [LegacyBankingAclService.java](kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingAclService.java) & [LegacyBankingController.java](kode/bank-legacy/src/main/java/com/example/belajar/LegacyBankingController.java): Pemroses ISO 8583 (`0200` -> `0210` dengan DE39 `00`/`51`/`55`/`61`, reversal `0420` -> `0430`), masker PAN & PIN block, adapter SOAP XML inquiry saldo, rekonsiliasi CSV SFTP BI-FAST, dan router Strangler Fig.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Bank Kenari

Pada [Capstone Mini Core Banking](../../capstone-core-banking/README.md), modul ini mewujudkan Acceptance Criteria M5 untuk simulator ATM ISO 8583 (`0200`/`0210`, `0420` reversal `BR-14`, larangan log PIN block), adapter SOAP/SFTP rekonsiliasi BI-FAST, serta isolasi protokol lama lewat ACL.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `java -ea <NamaFile>.java`:

1. **Latihan 1 — ISO 8583 ATM Processor:** Tangani MTI `0200` (`011000`, `311000`) -> `0210` DE39 (`00`/`51`/`55`/`61`) dan reversal `0420` -> `0430` idempotent. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — PAN & PIN Log Masker:** Masking DE2 PAN (6 awal, 4 akhir) dan redaksi penuh DE52 PIN block. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — SOAP Balance ACL Adapter:** Parse request SOAP XML inquiry saldo dan bentuk envelope respons XML. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — SFTP Settlement Reconciler:** Rekonsiliasi baris CSV settlement BI-FAST terhadap ledger internal dan laporkan selisih nominal. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Pemroses ISO 8583 (`0200`/`0420`), masking PAN/PIN, adapter SOAP, dan rekonsiliasi SFTP BI-FAST siap diterapkan pada [Capstone Mini Core Banking M5](../../capstone-core-banking/README.md).

---

← [47 · Integrasi layanan Indonesia](../47-integrasi-layanan-indonesia/README.md) · [Bagian VI](../README.md) · [Silabus](../../../SILABUS.md) · [49 · AI/LLM](../49-ai-llm/README.md) →
