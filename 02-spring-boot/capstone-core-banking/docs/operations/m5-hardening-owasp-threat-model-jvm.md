# Hardening M5: OWASP API Top 10, Rotasi Key NIK, Threat Model, & Review JVM

## 1. Checklist OWASP API Top 10 Bank Kenari

| Kode | Risiko | Kontrol Terverifikasi |
|---|---|---|
| API1 | Broken Object Level Authorization | Filter `cifId` & kepemilikan rekening + audit trail |
| API2 | Broken Authentication | JWT + RBAC, RSA `SHA256withRSA` SNAP B2B, toleransi `X-TIMESTAMP` ±5 menit |
| API3 | Broken Object Property Level Authorization | Masking PAN `627412******1234`, redaksi `DE52` PIN block & NIK |
| API4 | Unrestricted Resource Consumption | Rate limit `429`, chunk 500 EOD, batas ukuran payload |
| API5 | Broken Function Level Authorization | Pemisahan Maker-Checker (`BR-29`/`BR-30`) dan role operator EOD |
| API6 | Unrestricted Access to Sensitive Business Flows | Pessimistic lock saldo, `X-EXTERNAL-ID` harian, reversal ATM `0420` (`BR-14`) |
| API7 | Server-Side Request Forgery | Allowlist host BI-FAST/QRIS simulator & blokir metadata IP |
| API8 | Security Misconfiguration | Non-root layered container, header keamanan, tidak ada secret plaintext |
| API9 | Improper Inventory Management | Versioning `/v1.0/*`, Strangler Fig router per cabang |
| API10 | Unsafe Consumption of APIs | HMAC-SHA512 `MessageDigest.isEqual`, circuit breaker, filter prompt injection SOP |

## 2. Rotasi Key Enkripsi NIK (AES-256-GCM Bertahap)

- Setiap ciphertext NIK menyimpan prefix versi key (`v1:<iv>:<cipher>`, `v2:<iv>:<cipher>`).
- Tahap 1: Layanan membaca dengan `v1` atau `v2`, namun menulis data baru dengan `v2`.
- Tahap 2: Job migrasi background me-re-encrypt baris `v1` -> `v2` secara idempotent per batch 500 CIF sebelum key `v1` dinonaktifkan.

## 3. Threat Model Satu Halaman & Review JVM

- **Aset Kritis:** Saldo rekening GL `2-1000`/`2-1100`, NIK nasabah, PIN block ATM, dan kunci privat/secret SNAP BI.
- **Ancaman Utama:** Replay `X-TIMESTAMP` (mitigasi selisih ≤ 5 menit), double-posting saat timeout ATM/BI-FAST (`0420` reversal + `X-EXTERNAL-ID`), dan kebocoran PII lewat asisten CS RAG (guardrail PII + filter prompt injection).
- **Review JVM Load Test:** Jalankan `jcmd <pid> Thread.print` untuk memastikan tidak ada deadlock atau pinning virtual threads, `jcmd <pid> JFR.start duration=60s` untuk hotspot CPU, dan pantau pause GC G1GC/ZGC agar p99 < 200 ms.
