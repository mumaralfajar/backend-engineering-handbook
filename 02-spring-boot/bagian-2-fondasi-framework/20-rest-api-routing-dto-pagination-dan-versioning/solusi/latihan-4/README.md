# Penjelasan Solusi Latihan 4 — Path Segment Versioning Native Spring Framework 7

## Kenapa pendekatan ini dipilih

Selain header `API-Version`, Spring Framework 7 mendukung pembacaan versi langsung dari segmen path URL memakai `ApiVersionConfigurer.usePathSegment(1)` pada rute `/api/{version}/rates` lengkap dengan `setVersionRequired(true)` dan `addSupportedVersions("1.0", "2.0")` sehingga versi tidak sah langsung tertolak oleh infrastruktur framework tanpa `if/else` manual di controller.
