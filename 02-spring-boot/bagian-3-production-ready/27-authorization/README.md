# Modul 27 · Authorization

> **Track:** Spring Boot (Java) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 26 (Authentication)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Mengatur pembatasan akses tingkat URL pada `SecurityFilterChain` menggunakan `authorizeHttpRequests` dan peran ([RBAC](../../../05-lampiran/glosarium.md#rbac)).
2. Menerapkan otorisasi tingkat method dengan `@PreAuthorize`, SpEL, serta custom `PermissionEvaluator` untuk aturan berbasis atribut ([ABAC](../../../05-lampiran/glosarium.md#abac)).
3. Mengimplementasikan kontrol ganda **maker-checker** (dual control) perbankan (`BR-29` dan `BR-30`) yang menjamin pembuat transaksi tidak dapat menyetujui pengajuannya sendiri.
4. Menegakkan otorisasi berbasis lingkup data (data-level authorization) seperti pembatasan cabang antara teller/supervisor cabang `901` dan cabang `902`.

---

## Konsep

### 1. RBAC, Method Security & `PermissionEvaluator`

Setelah autentikasi memastikan *siapa* pengguna tersebut, otorisasi menentukan *apa* yang boleh dilakukannya. Di Spring Security:

- **URL-level (`authorizeHttpRequests`):** memblokir endpoint secara kasar berdasarkan role, misalnya `PUT /api/v1/products/**` hanya untuk `BACK_OFFICE`.
- **Method-level (`@EnableMethodSecurity` + `@PreAuthorize`):** mengevaluasi ekspresi SpEL seperti `@PreAuthorize("hasRole('SUPERVISOR') and @branchGuard.sameBranch(#approvalId, authentication)")`.

```mermaid
flowchart TD
    REQ["Request Transaksi / Approval (JWT sub, role, branchCode)"] --> RB{"Role diizinkan?"}
    RB -->|"Tidak (mis. TELLER ubah produk)"| E403A["403 Forbidden (ProblemDetail)"]
    RB -->|"Ya"| MC{"Butuh Maker-Checker (BR-29)?"}
    MC -->|"Nominal di bawah ambang"| POST["Langsung POSTED"]
    MC -->|"Melewati ambang"| PEND["Simpan PENDING_APPROVAL"]
    PEND --> CHK{"Checker != Maker & Cabang Sama?"}
    CHK -->|"Tidak"| E403B["403 Forbidden (ProblemDetail)"]
    CHK -->|"Ya"| APP["Eksekusi Ulang Validasi -> POSTED"]
```

### 2. Aturan Maker-Checker & Lingkup Cabang (`BR-29`, `BR-30`)

Pada sistem perbankan **Bank Kenari**, transaksi bernilai besar atau perubahan sensitif wajib melalui dua orang berbeda:

1. **Pembuat (maker):** misalnya `TELLER` mengajukan setoran > Rp100.000.000 atau transfer antarbank > Rp25.000.000. Status awal menjadi `PENDING_APPROVAL` (transaksi debit memasang hold saldo, sedangkan setoran kredit tidak memasang hold).
2. **Penyetuju (checker):** harus memiliki role `SUPERVISOR`, berasal dari **cabang yang sama** dengan transaksi, dan `sub` penyetuju **wajib berbeda** dari `sub` pembuat (diambil dari klaim [JWT](../../../05-lampiran/glosarium.md#jwt), bukan dari body request).
3. **Kedaluwarsa EOD:** pengajuan yang belum diputuskan hingga End of Day (EOD) otomatis berstatus `EXPIRED` dan hold dilepas.

> [!IMPORTANT]
> **Di production:** Aktifkan `@EnableMethodSecurity` pada kelas konfigurasi keamanan, implementasikan `PermissionEvaluator` khusus untuk objek domain perbankan, dan selalu lakukan validasi saldo, limit, serta status rekening ulang pada saat checker menekan tombol setuju—bukan hanya saat maker mengajukan.

> [!WARNING]
> **Jebakan:** Membaca ID maker atau checker dari JSON request body membuat seorang teller nakal bisa mengirim `"checkerId": "spv-lain"` untuk menyetujui transaksinya sendiri. Selalu ambil identitas aktor dari `Authentication.getName()` (klaim `sub` JWT) dan kembalikan [Problem Details](../../../05-lampiran/glosarium.md#problem-details) (`403`) bila `makerSub.equals(checkerSub)`.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek Spring Boot 4.2.0 / Java 25 (`bank-authz`) yang mengimplementasikan:

- `ApprovalWorkflowService`: menegakkan aturan maker-checker (`BR-29`, `BR-30`), pencegahan self-approval (`403`), isolasi cabang (`901` vs `902` -> `403`), serta pemisahan hold debit vs kredit.
- `AuthzController`: endpoint `PUT /api/v1/products/{code}` (khusus `BACK_OFFICE`), `POST /api/v1/transfers/high-value`, dan `POST /api/v1/approvals/{id}/approve`.
- `BankAuthzApplicationTests`: menguji `TELLER` ditolak `403` saat mengubah produk, `maker == checker` ditolak `403`, `SUPERVISOR` cabang berbeda ditolak `403`, dan `SUPERVISOR` cabang sama berhasil mem-posting transaksi.

```powershell
cd kode\bank-authz
.\mvnw.cmd test
```

---

## Konvensi & best practice production

- **Enforce `checker != maker` di domain service:** jangan hanya mengandalkan penyembunyian tombol di frontend.
- **Data-level scope per cabang:** selalu filter daftar antrean approval berdasarkan `branchCode` pengguna kecuali untuk peran audit/kantor pusat.
- **Catat setiap persetujuan & penolakan:** simpan keputusan checker beserta alasan di audit trail.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Mengecek role saja tanpa memeriksa `makerSub` vs `checkerSub` | Supervisor bisa menyetujui transaksi buatannya sendiri | Wajibkan `!makerSub.equals(checkerSub)` di service & policy |
| Memasang hold saldo pada transaksi kredit (setoran) | Dana nasabah justru terkunci saat penyetoran besar | Hanya pasang hold untuk transaksi debit (`BR-30`) |
| Tidak memverifikasi ulang saldo saat persetujuan | Saldo yang sempat terpakai membuat rekening minus saat di-approve | Validasi ulang saldo dan status rekening saat approval |

---

## Di dunia nyata

Pada **Bank Kenari (PT Bank Kenari Nusantara)**, ketika seorang teller di cabang `901` memproses setoran tunai Rp150.000.000, sistem tidak langsung menambah saldo rekening nasabah melainkan menahannya pada status `PENDING_APPROVAL`. Baru setelah supervisor di cabang `901` yang berbeda akun (`sub` berbeda) menyetujuinya, jurnal dibukukan. Jika supervisor cabang `902` mencoba menyetujuinya, request ditolak `403 Forbidden`.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Bangun `RoleAccessMatrix` yang memetakan izin `TELLER`, `CS`, `SUPERVISOR`, dan `BACK_OFFICE` secara fail closed.
2. **Latihan 2 (`solusi/latihan-2/`):** Implementasikan `MakerCheckerGuard` untuk menolak self-approval dan membedakan aturan hold debit vs kredit.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `BranchScopeEvaluator` yang memeriksa kecocokan `branchCode` antara supervisor dan transaksi cabang.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `ApprovalExpiryChecker` untuk menandai pengajuan yang melewati tanggal EOD sebagai `EXPIRED`.

---

## Ringkasan dan Referensi resmi

- **`authorizeHttpRequests` + `@PreAuthorize`** memadukan kontrol akses berbasis role dan atribut objek.
- **Maker-checker (`BR-29`, `BR-30`)** menjamin kontrol ganda lintas aktor dan cabang pada transaksi bernilai besar.
- Referensi resmi:
  - [Spring Security Reference: Method Security](https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html)
  - [Spring Security Reference: Authorize HTTP Requests](https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html)

---

## Checkpoint capstone

- [x] Pembatasan role (`TELLER`, `BACK_OFFICE`, `SUPERVISOR`), aturan maker-checker (`BR-29`, `BR-30`), isolasi cabang, dan kedaluwarsa EOD telah diterapkan pada [Capstone Mini Core Banking Milestone M2](../../capstone-core-banking/README.md).

---

← [26 · Authentication](../26-authentication/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) · [28 · Security hardening & kepatuhan](../28-security-hardening-dan-kepatuhan/README.md) →
