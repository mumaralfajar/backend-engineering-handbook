# Laporan Performa Sebelum & Sesudah Optimasi — Mini ERP (M3)

Dokumen ini merangkum tolok ukur performa untuk `M3-F08` pada [Capstone Mini ERP Manufaktur](../../README.md):

| Skenario | Sebelum Optimasi | Sesudah Optimasi | Target SLA |
|---|---|---|---|
| Parsing 1.000 baris BOM | `string.Split` (alokasi tinggi di Gen0) | `ReadOnlySpan<char>` zero-alloc | <= 5 ms |
| GraphQL daftar PO + Supplier + Lines | 1 + 2N query (N+1) | 3 query tetap (`BatchDataLoader`) | Query SQL konstan |
| Batch async 100 mutasi paralel | `.Result` (thread starvation) | `async/await` + `SemaphoreSlim(16)` | p95 <= 150 ms |

Semua skenario diverifikasi otomatis oleh `MiniErpM3Tests` pada `MiniErp.slnx`.
