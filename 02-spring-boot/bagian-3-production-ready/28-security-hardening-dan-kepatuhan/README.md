# Modul 28 · Security hardening & kepatuhan

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±6 jam · **Prasyarat:** Modul 26 & 27 (Authentication, Authorization)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Memetakan risiko OWASP API Security Top 10 serta mengonfigurasi [CORS](../../../05-lampiran/glosarium.md#cors), proteksi [CSRF](../../../05-lampiran/glosarium.md#csrf), header keamanan HTTP, dan mitigasi [XSS](../../../05-lampiran/glosarium.md#xss).
2. Menerapkan [rate limiting](../../../05-lampiran/glosarium.md#rate-limiting) per aktor/IP (seperti Bucket4j) yang mengembalikan status `429 Too Many Requests` beserta header `Retry-After`.
3. Melindungi data pribadi NIK nasabah (`BR-31`) dengan [authenticated encryption](../../../05-lampiran/glosarium.md#authenticated-encryption) AES-256-GCM (IV acak 12 byte), blind index [HMAC](../../../05-lampiran/glosarium.md#hmac)-SHA256 berkunci terpisah, serta masking `3171********0001`.
4. Membangun [audit trail](../../../05-lampiran/glosarium.md#audit-trail) append-only berantai hash (`BR-32`) beserta *signed checkpoint anchor* eksternal, serta memahami batas threat model-nya dalam konteks UU PDP dan regulasi OJK.

---

## Konsep

### 1. Hardening HTTP, Rate Limiting & OWASP API Top 10

API perbankan harus menutup celah klasik sebelum request menyentuh domain service:

- **CORS & CSRF:** daftarkan origin frontend internal Bank Kenari secara eksplisit di `CorsConfigurationSource`; untuk API stateless ber-Bearer JWT, CSRF dapat dinonaktifkan secara terukur, namun cookie-based session wajib memakai token CSRF.
- **Security headers:** aktifkan `X-Content-Type-Options: nosniff`, `Strict-Transport-Security`, dan `Content-Security-Policy` agar respons JSON/HTML tidak disalahgunakan untuk XSS.
- **Rate limiting (Bucket4j):** batasi jumlah request per pengguna atau IP pada endpoint sensitif (login, cek NIK, transfer) dan balas `429` dengan header `Retry-After` serta body [Problem Details](../../../05-lampiran/glosarium.md#problem-details).

### 2. Perlindungan NIK (`BR-31`) & Audit Trail Hash-Chained (`BR-32`)

```mermaid
flowchart LR
    NIK["NIK Asli 16 Digit"] --> ENC["AES-256-GCM + IV Acak 12 Byte"]
    NIK --> IDX["HMAC-SHA256 Blind Index"]
    NIK --> MSK["Masking 3171********0001"]
    ENC --> DB["Simpan Ciphertext + Tag"]
    IDX --> DB
    MSK --> API["Tampilkan di Respons & Log"]
```

- **Mengapa enkripsi + blind index?** Ciphertext AES-256-GCM dengan IV acak selalu berbeda untuk NIK yang sama sehingga aman dari analisis frekuensi, namun tidak bisa dicari langsung memakai `WHERE nik_enc = ?`. Blind index HMAC-SHA256 memakai kunci berbeda memungkinkan pencarian eksak tanpa membuka NIK asli.
- **Audit trail berantai hash (`BR-32`) & batas threat model:** setiap entri audit menyimpan `prevHash` dan `entryHash = SHA-256(prevHash + "|" + payload)`. Rantai SHA-256 tanpa kunci mendeteksi perubahan baris yang tidak disertai penghitungan ulang hash, **tetapi** pihak yang memiliki akses tulis untuk menulis ulang seluruh rantai atau memotong entri terakhir (*tail truncation*) tetap dapat menghasilkan rantai yang valid secara internal. Untuk bukti *tamper-evident* yang kuat, anchor checkpoint (`seq`, `entryHash`) secara eksternal dengan tanda tangan HMAC/asimetris atau simpan di penyimpanan immutable/WORM.

> [!IMPORTANT]
> **Di production:** Gunakan Bucket4j + Redis untuk rate limit terdistribusi lintas pod, simpan kunci AES-256-GCM dan kunci HMAC blind index secara terpisah di KMS/Vault (bukan di `application.yml`), dan pertimbangkan Hibernate Envers atau tabel append-only dengan hak `REVOKE UPDATE, DELETE` untuk jejak audit.

> [!WARNING]
> **Jebakan:** Menggunakan IV statis pada AES-256-GCM atau memakai kunci yang sama untuk enkripsi dan blind index menghancurkan jaminan kerahasiaan data pribadi. Selain itu, jangan pernah menulis NIK mentah ke file log atau pesan error `ProblemDetail`.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-security`) yang mengimplementasikan:

- `KenariNikCryptoService`: [enkripsi](../../../05-lampiran/glosarium.md#encryption) AES-256-GCM (IV 12 byte acak setiap panggilan), blind index HMAC-SHA256 dengan kunci terpisah, serta fungsi `maskNik`.
- `KenariAuditChainService`: pencatatan audit append-only berantai SHA-256, `createCheckpoint()` / `verifyAgainstCheckpoint()` untuk mendeteksi *full-chain rewrite* maupun *tail truncation*.
- `KenariRateBucketService`: pembatas request per aktor berbasis `Clock` yang dapat disuntikkan.
- `KenariSecurityController`: endpoint terautentikasi JWT (`POST /api/v1/customers/nik-register`, `POST /api/v1/customers/lookup-by-nik`, dan `GET /api/v1/audit/verify`) dengan `@Valid`, respons `429` + `Retry-After`, serta `ProblemDetail`.
- `BankSecurityApplicationTests`: memverifikasi `401`/`400`, keunikan ciphertext per IV, pencarian via blind index tanpa membocorkan `blindIndex` atau NIK di URL, deteksi tampering/rewrite/truncation audit chain, dan pemblokiran `429` yang kebal spoofing `X-Actor-Sub`.

```powershell
cd kode\bank-security
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Pisahkan kunci enkripsi dan kunci blind index:** rotasi salah satu kunci tidak membahayakan fungsi yang lain.
- **Masking di layer representasi:** DTO respons hanya mengembalikan `3171********0001` kecuali untuk endpoint khusus yang diaudit ketat.
- **Verifikasi rantai audit berkala:** jalankan job rekonsiliasi hash chain setiap malam sebelum tutup hari.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Mencatat NIK atau nomor kartu mentah di log | Pelanggaran UU PDP dan kebocoran data sensitif | Masking NIK (`3171********0001`) sebelum logging |
| Memakai IV tetap pada AES-GCM | Kebocoran plaintext jika dua record memakai kunci dan IV sama | Bangkitkan `SecureRandom` 12 byte baru untuk setiap enkripsi |
| Mengembalikan `429` tanpa header `Retry-After` | Client terus mengulang request tanpa jeda (thundering herd) | Sertakan header `Retry-After` dalam detik dan body RFC 9457 |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, saat Customer Service mendaftarkan nasabah baru, NIK tidak pernah disimpan sebagai teks polos maupun di-log secara utuh. Sistem mengenkripsi NIK dengan AES-256-GCM, menghitung blind index HMAC-SHA256 untuk cek duplikasi, mengembalikan format `3171********0001`, dan mencatat aktivitas ke audit log berantai hash dengan checkpoint tertandatangani sebagai bagian dari kontrol teknis keamanan (sebagai pelengkap kewajiban hukum/prosedural lain dalam UU PDP dan POJK).

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `NikAesGcmCipher` untuk membuktikan dua enkripsi NIK yang sama menghasilkan IV dan ciphertext berbeda.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `NikBlindIndex` dengan HMAC-SHA256 dan validasi bahwa pencarian deterministik bekerja tanpa menyimpan teks polos.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `AuditHashChain` yang mampu mendeteksi perubahan satu karakter pada entri masa lalu.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `UserRateBucket` yang mengembalikan sisa kuota dan waktu tunggu `Retry-After` saat batas terlampaui.

---

## Ringkasan dan Referensi resmi

- **Security hardening** memadukan proteksi lapisan transport/HTTP (CORS, CSRF, rate limit `429`) dan perlindungan data sensitif di penyimpanan.
- **AES-256-GCM + HMAC blind index + audit hash chain ber-anchor** adalah kontrol teknis untuk kerahasiaan, pencarian aman, dan integritas jejak audit (`BR-31`, `BR-32`); pemenuhan regulasi UU PDP dan OJK tetap menuntut pemetaan kewajiban hukum (dasar pemrosesan, retensi, hak subjek, tata kelola) dan tinjauan kepatuhan menyeluruh.
- Referensi resmi:
  - [Spring Security: CORS & CSRF](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)
  - [OWASP API Security Top 10](https://owasp.org/API-Security/)
  - [Bucket4j Documentation](https://bucket4j.com/)
  - [UU Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi](https://peraturan.bpk.go.id/Details/229798/uu-no-27-tahun-2022)

---

## Checkpoint capstone

- [x] Rate limiting `429` + `Retry-After`, perlindungan NIK (`BR-31`: AES-256-GCM + HMAC blind index + masking), dan audit trail hash-chained (`BR-32`) telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [27 · Authorization](../27-authorization/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [29 · Testing lanjutan](../29-testing-lanjutan/README.md) →
