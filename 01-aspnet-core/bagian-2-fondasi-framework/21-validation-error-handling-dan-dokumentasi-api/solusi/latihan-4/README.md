# Solusi Latihan 4 · OpenAPI Bawaan (.NET 10) dan Scalar UI

## Kenapa desain ini dipilih?

Pada `latihan-4`, `Microsoft.AspNetCore.OpenApi` menghasilkan spesifikasi OpenAPI langsung dari metadata Minimal APIs tanpa bergantung pada Swashbuckle, lalu `AddDocumentTransformer` mengisi metadata resmi perusahaan secara terpusat. `Scalar.AspNetCore` dipasang hanya pada environment development agar tampilan dokumentasi interaktif tidak terbuka ke publik secara tidak sengaja di production.
