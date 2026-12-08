# Penjelasan Solusi Latihan 4 — API Versioning URL & Header via `Asp.Versioning.Http`

## Kenapa pendekatan ini dipilih

Mendukung sekaligus `UrlSegmentApiVersionReader` (`/api/v2/orders`) dan `HeaderApiVersionReader("X-Api-Version")` (`/api/orders`) memberi fleksibilitas migrasi kontrak API sambil menjaga `ReportApiVersions = true` agar setiap respons mengiklankan header resmi `api-supported-versions` dan `api-deprecated-versions` kepada integrasi mitra.
