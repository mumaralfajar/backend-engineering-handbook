# ADR-001 · Sinkronisasi Kontrak Mini Core Banking ↔ FinCore Portal

- **Status:** Accepted (Fase 0 / Pra-M1)
- **Konteks:** Aplikasi frontend pendamping [FinCore Portal](https://github.com/mumaralfajar/frontend-engineering-handbook/tree/main/03-angular/capstone-fincore-portal) (Angular 22) sudah diimplementasikan hingga Milestone M5, sementara backend `Mini Core Banking` (Spring Boot 4) akan mulai dibangun pada Milestone M1. Teridentifikasi perbedaan penamaan entitas, peran, dan representasi nominal antara kedua spesifikasi.
- **Keputusan:**
  1. **Identitas & Domain:** Core domain backend tetap memakai **PT Bank Kenari Contoh (`990`)** sebagai sumber kebenaran pembukuan, sedangkan endpoint BFF/API mendukung profil tenant/portal `FinCore` (`fincore.test`) melalui header opsional `X-FinCore-Channel`.
  2. **Pemetaan Role (ACL / RBAC):** Lapisan adapter API memetakan peran internal core banking ke peran portal frontend:
     - `TELLER` ↔ `TELLER_MAKER`
     - `CS` ↔ `CS_AGENT`
     - `SUPERVISOR` ↔ `SUPERVISOR_CHECKER`
     - `AUDITOR` ↔ `AUDITOR_READONLY`
  3. **Representasi Nominal Uang (`BigDecimal` ↔ `amount_idr`):** Database & double-entry ledger tetap memakai `NUMERIC(19, 2)` (`BigDecimal`) untuk akurasi bunga/pajak EOD, sedangkan kontrak JSON portal IDR (`amount_idr`) dikonversi secara deterministik ke integer rupiah (`RoundingMode.HALF_EVEN`) pada lapisan DTO/ACL tanpa mengubah angka ledger.
  4. **Kontrak Lintas Sistem yang Dipertahankan Seragam:** Prefix `/api/v1`, error RFC 9457 `ProblemDetail`, `Idempotency-Key`, `X-Correlation-Id`, W3C `traceparent`, masking NIK (`3171********0001`), dan aturan pemisahan Maker–Checker.
- **Konsekuensi:** Implementasi M1 Spring Boot dapat langsung diuji terhadap kontrak Angular FinCore Portal tanpa merusak desain pembukuan `BigDecimal` di modul-modul lanjutan.
