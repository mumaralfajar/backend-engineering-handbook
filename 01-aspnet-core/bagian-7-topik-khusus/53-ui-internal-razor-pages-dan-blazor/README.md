# Modul 53 — UI Internal dengan Razor Pages & Blazor SSR (Opsional)

<!-- Prasyarat & target belajar -->
> **Prasyarat:** [Modul 52 — Workflow & Approval Engine](../52-workflow-dan-approval-engine/README.md) · **Target:** Menentukan kapan server-side UI cocok untuk sistem internal, memahami Razor Pages dan Blazor Static SSR (termasuk `[SupplyParameterFromForm]` dan interaktivitas selektif), serta mengamankan halaman internal dengan autentikasi Entra ID ([OIDC](../../../05-lampiran/glosarium.md#oidc)) dan anti-forgery token.

---

## Kapan Server-Side UI Cocok, Razor Pages, & Blazor SSR

Untuk halaman back-office internal seperti antrean approval PR atau pengelolaan master data PT Jati Rekaan Furnitama, membangun SPA React/Angular terpisah sering menambah biaya pipeline dan duplikasi DTO. Server-side rendering di .NET 10 memberi alternatif yang ringkas:

1. **Razor Pages:** Pola page-focused (`Index.cshtml` + `PageModel` C#) yang sangat cocok untuk form CRUD sederhana dan laporan HTML/cetak dengan proteksi anti-forgery bawaan.
2. **Blazor Static SSR (.NET 8–10):** Merender komponen Razor langsung menjadi HTML di server tanpa membuka koneksi WebSocket SignalR kecuali komponen tersebut secara eksplisit memakai `@rendermode InteractiveServer` atau `InteractiveAuto`.
3. **Autentikasi Entra ID (OIDC):** Halaman internal dilindungi Microsoft Entra ID (OIDC) + Cookie authentication, sehingga hanya pengguna terautentikasi ber-role approver yang bisa melihat dan memproses form approval.

```mermaid
flowchart LR
    USR["Approver Internal (Browser)"] -->|OIDC Entra ID| AUTH["Cookie + ClaimsPrincipal"]
    AUTH --> SSR["Blazor Static SSR / Razor Pages"]
    SSR -->|POST Form + AntiForgeryToken| ACT["Approval PR Handler"]
    ACT -->|Catat Audit| AUD["Audit Trail ERP"]
```

---

## Keamanan Form & Jebakan Interaktivitas

- **Anti-Forgery Token:** Setiap `<form method="post">` di Razor Pages maupun Blazor SSR wajib membawa `__RequestVerificationToken` untuk mencegah serangan CSRF.
- **HTML Encoding Otomatis:** Razor otomatis meng-encode output `@Model.Notes` sehingga catatan PR tidak bisa menyuntikkan skrip XSS.

> [!IMPORTANT]
> **Di production:** Gunakan Blazor Static SSR sebagai mode default untuk halaman daftar dan form back-office, dan nyalakan `InteractiveServer` hanya pada komponen kecil yang benar-benar butuh state UI real-time.

> [!WARNING]
> **Jebakan:** Membuka endpoint POST approval HTML tanpa memvalidasi anti-forgery token memungkinkan situs luar memicu persetujuan PR secara diam-diam saat approver sedang login ke portal internal.

---

## Contoh Kode & Uji Lokal

Proyek [kode/ErpInternalUi.slnx](kode/ErpInternalUi.slnx) memodelkan portal approval internal SSR:
- [Program.cs](kode/src/Belajar.InternalUi/Program.cs): Endpoint HTML server-rendered `/ui/pr-approvals` (HTML-encoded, dilindungi klaim OIDC/Entra ID) dan handler `POST /ui/pr-approvals/{id}/approve` dengan validasi anti-forgery token.

Jalankan pengujian modul ini di PowerShell:

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

---

## Hubungan ke Capstone Mini ERP Manufaktur

Pada [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md), modul ini mewujudkan Acceptance Criteria M5 (`M5-F10`) untuk UI internal sederhana berbasis server-side rendering untuk approval PR.

---

## Latihan Mandiri

Kerjakan 4 latihan berikut tanpa melihat folder `solusi/`, lalu jalankan dengan `dotnet run <NamaFile>.cs`:

1. **Latihan 1 — SSR vs SPA Decision Advisor:** Rekomendasikan `BLAZOR_SSR` untuk form approval back-office dan `SPA` untuk kanvas interaktif kompleks. (Bandingkan dengan [solusi/latihan-1](solusi/latihan-1/README.md))
2. **Latihan 2 — Anti-Forgery Token Validator:** Tolak submission form POST yang tidak memiliki anti-forgery token valid. (Bandingkan dengan [solusi/latihan-2](solusi/latihan-2/README.md))
3. **Latihan 3 — PR Approval HTML Renderer:** Render daftar PR ke HTML dengan `WebUtility.HtmlEncode` untuk mencegah XSS. (Bandingkan dengan [solusi/latihan-3](solusi/latihan-3/README.md))
4. **Latihan 4 — Entra ID OIDC Claim Guard:** Wajibkan klaim `oid` dan role `Approver` sebelum mengakses halaman approval internal. (Bandingkan dengan [solusi/latihan-4](solusi/latihan-4/README.md))

---

## Checkpoint Capstone

- [x] Halaman approval PR server-rendered, proteksi klaim Entra ID, dan anti-forgery guard siap diterapkan pada [Capstone Mini ERP Manufaktur M5](../../capstone-erp-manufaktur/README.md).

---

← [52 · Workflow & approval engine](../52-workflow-dan-approval-engine/README.md) · [Bagian VII](../README.md) · [Silabus](../../../SILABUS.md) · [Capstone Mini ERP Manufaktur](../../capstone-erp-manufaktur/README.md) →
