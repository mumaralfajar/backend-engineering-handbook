# Modul 34 · File, dokumen & notifikasi

> **Track:** ASP.NET Core (.NET 10) · **Bagian III:** Production-ready · **Estimasi:** ±5 jam · **Prasyarat:** Modul 31 & 32 (Jobs, messaging)

---

## Tujuan pembelajaran

Setelah menyelesaikan modul ini, Anda mampu:

1. Menangani upload dan download [stream](../../../05-lampiran/glosarium.md#stream) (`IFormFile`, `PipeReader`, `Results.Stream`) serta memvalidasi batas ukuran dan magic-byte file PDF invoice supplier.
2. Menyimpan dokumen ke [object storage](../../../05-lampiran/glosarium.md#object-storage) Azure Blob Storage / Azurite (`M2-F10`) dan menerbitkan [signed URL](../../../05-lampiran/glosarium.md#signed-url) (SAS URL) berumur 15 menit.
3. Menghasilkan PDF Purchase Order (QuestPDF) dan mengirimkannya lewat email (MailKit/Mailpit) secara [idempoten](../../../05-lampiran/glosarium.md#idempotency) (`M2-F09`).
4. Membangun bulk import master item Excel/CSV (ClosedXML) untuk 1.000 baris dengan validasi seluruh baris terlebih dahulu sebelum menyimpan (all-or-nothing, tanpa menyimpan sebagian).

---

## Konsep

### 1. Validasi Upload, Azure Blob Storage / Azurite & SAS URL

```mermaid
flowchart LR
    UP["Upload PDF Invoice Supplier"] --> MAG{"Magic-Byte %PDF- & Ukuran <= 5MB?"}
    MAG -->|"Tidak"| E400["400 Bad Request (ProblemDetails)"]
    MAG -->|"Ya"| BLOB["Simpan ke Blob Storage / Azurite"]
    BLOB --> SAS["Terbitkan SAS URL (TTL 15 Menit)"]
    SAS -->|"Valid <= 15m"| DL["Stream PDF"]
    SAS -->|"Expired > 15m"| E403["403 Forbidden"]
```

- **Validasi magic-byte:** periksa byte awal `%PDF-` pada stream sebelum menulis ke Blob Storage agar file executable yang disamarkan sebagai `.pdf` langsung ditolak.
- **Azurite & SAS URL:** di lingkungan lokal, Azurite menyediakan emulator Azure Blob Storage kompatibel penuh sehingga `BlobServiceClient` dan `BlobSasBuilder` bekerja identik dengan cloud.

### 2. Generasi PDF PO, Email & Bulk Import 1.000 Item Atomik

- **PDF Purchase Order & MailKit (`M2-F09`):** QuestPDF menyusun PDF PO (`PO/JRF/2026/06/00001`), lalu MailKit mengirimkannya ke Mailpit dengan kunci idempotency agar retry tidak mengirim email ganda ke supplier.
- **Import 1.000 item (ClosedXML):** seluruh baris harus divalidasi terlebih dahulu (kode item unik, satuan dasar valid, harga >= 0). Jika ada 1 baris saja yang error (mis. baris ke-750), **0 baris disimpan** dan API mengembalikan daftar error per baris (`422 ProblemDetails`).

> [!IMPORTANT]
> **Di production:** Gunakan `Azure.Storage.Blobs` menunjuk ke Azurite (dev) atau Azure Blob Storage dengan Managed Identity (prod), QuestPDF untuk layout PDF, ClosedXML untuk `.xlsx`, dan MailKit untuk SMTP.

> [!WARNING]
> **Jebakan:** Menyimpan baris valid satu per satu di dalam loop import Excel tanpa transaksi atau pra-validasi membuat kegagalan di baris ke-800 meninggalkan 799 item setengah masuk yang sulit dibersihkan oleh PPIC.

---

## Praktik

Folder [`kode/`](kode/README.md) berisi proyek .NET 10 (`ErpFilesNotif.slnx`) untuk ERP **PT Jati Rekaan Furnitur (`JRF`)**:

- `ErpDocumentsService`: validasi magic-byte PDF (`%PDF-`), penyimpanan blob + penerbitan & verifikasi signed URL 15 menit bertipe `TimeProvider`, generasi PDF PO + email idempoten, serta bulk import 1.000 item yang bersifat all-or-nothing.
- `Program.cs`: `POST /api/v1/invoices/upload`, `GET /api/v1/blobs/download`, `POST /api/v1/purchase-orders/{poNo}/send-pdf`, dan `POST /api/v1/items/bulk-import` dengan respons [Problem Details](../../../05-lampiran/glosarium.md#problem-details).
- `FilesNotifIntegrationTests`: menguji penolakan upload bukan PDF (`400`), validitas signed URL sebelum 15 menit dan `403` setelah 15 menit via `TimeProvider`, email PO idempoten, serta import 1.000 baris yang menolak menyimpan sebagian saat 1 baris invalid dan menyimpan 1.000 baris saat semua valid.

```powershell
dotnet test kode\ErpFilesNotif.slnx
```

---

## Konvensi & best practice production

- **Validasi seluruh baris import sebelum menulis ke database:** kumpulkan `List<RowError>` dan kembalikan sekaligus agar PPIC bisa memperbaiki semua kesalahan dalam satu kali unggah.
- **Batasi ukuran upload:** atur `[RequestSizeLimit]` atau `FormOptions.MultipartBodyLengthLimit`.
- **Gunakan key blob terstruktur:** misalnya `invoices/{company}/{yyyy}/{MM}/{invoiceNo}.pdf`.

---

## Kesalahan umum (anti-pattern)

| Kesalahan | Dampak | Perbaikan |
|---|---|---|
| Menyimpan sebagian baris Excel yang valid saat baris lain error | Data master setengah jadi dan duplikasi saat re-import | Validasi 100% baris dulu baru simpan dalam 1 transaksi |
| Mengecek ekstensi `.pdf` tanpa memeriksa magic-byte | File berbahaya lolos ke storage | Periksa header byte `%PDF-` di awal stream |
| Mengirim email PO langsung tanpa kunci idempotency | Supplier menerima puluhan email untuk PO yang sama saat retry | Catat `notificationKey` sebelum memanggil SMTP |

---

## Di dunia nyata

Pada **PT Jati Rekaan Furnitur (`JRF`)**, PPIC mengunggah 1.000 item baru komponen furnitur sekaligus saat pembukaan lini produksi baru. Jika baris ke-512 memiliki harga negatif, sistem mengembalikan daftar error baris ke-512 tanpa menyimpan satu pun item. Setelah diperbaiki, seluruh 1.000 item tersimpan rapi dalam satu transaksi.

---

## Latihan

1. **Latihan 1 (`solusi/latihan-1/`):** Implementasikan `InvoiceMagicByteCheck` untuk membedakan PDF sah (`%PDF-`) dari payload palsu.
2. **Latihan 2 (`solusi/latihan-2/`):** Bangun `AtomicBulkItemImporter` yang memvalidasi 1.000 baris dan menjamin 0 item tersimpan jika ada error.
3. **Latihan 3 (`solusi/latihan-3/`):** Buat `BlobSasUrlSigner` berbasis `TimeProvider` dengan TTL 15 menit.
4. **Latihan 4 (`solusi/latihan-4/`):** Implementasikan `PoEmailDeduplicator` agar pengiriman PDF PO tidak berulang untuk kunci yang sama.

---

## Ringkasan dan Referensi resmi

- **Stream + magic-byte + Azure Blob SAS URL** menjaga keamanan dan efisiensi penyimpanan dokumen ERP.
- **All-or-nothing bulk import + PDF PO & email idempoten** mencegah data parsial dan spam ke supplier (`M2-F09`, `M2-F10`).
- Referensi resmi:
  - [Upload files in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/mvc/models/file-uploads)
  - [Azure Blob Storage client library for .NET](https://learn.microsoft.com/en-us/azure/storage/blobs/storage-quickstart-blobs-dotnet)

---

## Checkpoint capstone

- [x] PDF PO + email idempoten (`M2-F09`), upload invoice magic-byte + Blob SAS URL 15 menit (`M2-F10`), dan bulk import 1.000 item all-or-nothing telah diterapkan pada [Capstone Mini ERP Manufaktur Milestone M2](../../capstone-erp-manufaktur/README.md).

---

← [33 · HTTP client, integrasi pihak ketiga & resilience](../33-http-client-integrasi-pihak-ketiga-dan-resilience/README.md) · [Bagian III](../README.md) · [Silabus](../../../SILABUS.md) →
