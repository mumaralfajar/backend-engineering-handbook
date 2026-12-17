# Modul 52 — Workflow & Approval Engine di ASP.NET Core

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 51 — Aspire Lanjutan & Cloud-Native .NET](../51-aspire-lanjutan-dan-cloud-native-dotnet/README.md) · **Target:** Merancang state machine dokumen ERP, mengonfigurasi matriks approval bertingkat berbasis data, menerapkan delegasi sementara dengan [Audit Trail](../../../05-lampiran/glosarium.md#audit-trail), eskalasi otomatis bila approval tertunda, serta integrasi notifikasi [Idempotent](../../../05-lampiran/glosarium.md#idempotency).

---

## State Machine, Matriks Approval, Delegasi, & Eskalasi

Pada ERP PT Jati Rekaan Furnitama, aturan persetujuan PR/PO sering berubah (misalnya batas nominal kepala cabang vs direktur). Karena itu aturan approval tidak boleh di-hardcode di controller:

1. **State Machine Dokumen:** Transisi status dikunci eksplisit (`Draft` → `Submitted` → `Level1Approved` → `Approved` / `Rejected`). Transisi melompat langsung dari `Draft` ke `Approved` wajib ditolak.
2. **Matriks Approval Data-Driven:** Tabel aturan memetakan rentang nilai transaksi ke daftar level approver (misalnya <= Rp10.000.000 cukup `PurchasingManager`; > Rp10.000.000 butuh `PurchasingManager` lalu `FinanceDirector`).
3. **Delegasi & Eskalasi Otomatis:**
   - Approver yang cuti dapat mendelegasikan wewenangnya ke pengganti selama periode aktif, dan **setiap approval atas nama delegasi dicatat di audit trail**.
   - Job scheduler memeriksa dokumen yang tertunda lebih dari **2 hari kerja**, lalu otomatis mengeskalasikan ke level di atasnya dan mengirim notifikasi.

```mermaid
flowchart LR
    DR["Draft"] -->|Submit| SUB["Submitted (Cek Matriks Nominal)"]
    SUB -->|Approve Level 1 / Delegasi| L1["Level1Approved"]
    SUB -->|Pending > 2 Hari Kerja| ESC["Eskalasi Otomatis + Notifikasi"]
    L1 -->|Approve Final| APP["Approved"]
```

---

## Aturan Integritas Approval & Audit

- **Anti Self-Approval:** Pembuat PR (`RequesterId`) tidak boleh menyetujui dokumennya sendiri, termasuk melalui jalur delegasi.
- **Audit Lengkap:** Setiap aksi mencatat `ActorId`, `OnBehalfOfId` (jika delegasi), timestamp UTC, dan transisi status.

> [!IMPORTANT]
> **Di production:** Simpan snapshot versi matriks approval yang berlaku saat PR disubmit agar perubahan aturan matriks di tengah jalan tidak membatalkan atau mengacaukan approval yang sedang berjalan.

> [!WARNING]
> **Jebakan:** Mengizinkan approver menyetujui dokumen lewat delegasi untuk PR yang ia buat sendiri (self-approval via proxy) membuka celah fraud pembelian.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpWorkflow.slnx](kode/ErpWorkflow.slnx) memodelkan engine approval ERP:
- [Program.cs](kode/src/Belajar.WorkflowApi/Program.cs): `ApprovalWorkflowEngine` dengan resolusi matriks bertingkat berdasar nominal, guard transisi state machine, anti self-approval, delegasi tercatat di audit trail, serta job eskalasi otomatis bila pending > 2 hari kerja.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F09`) untuk matriks approval yang bisa dikonfigurasi lewat data, eskalasi otomatis jika tertunda > 2 hari kerja, serta pencatatan delegasi di audit trail.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — Approval Matrix Resolver:** Tentukan daftar role approver berdasarkan nominal dokumen PR. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Document State Machine Guard:** Tolak transisi status ilegal seperti `Draft -> Approved`. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — Approval Delegation Audit:** Catat `ActorId` dan `OnBehalfOfId` saat delegasi menyetujui dokumen, serta tolak self-approval. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Approval Escalation Scheduler:** Eskalasikan dokumen yang tertunda > 2 hari kerja dan antrekan notifikasi. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] State machine dokumen, matriks approval data-driven, delegasi beraudit, dan eskalasi > 2 hari kerja siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [51 · Aspire lanjutan & cloud-native .NET](../51-aspire-lanjutan-dan-cloud-native-dotnet/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [53 · UI internal dengan Razor Pages & Blazor SSR (opsional)](../53-ui-internal-razor-pages-dan-blazor/README.md) →
