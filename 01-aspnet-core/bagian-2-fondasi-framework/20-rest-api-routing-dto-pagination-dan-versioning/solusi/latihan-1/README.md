# Penjelasan Solusi Latihan 1 — Route Constraint, `[AsParameters]`, dan `TypedResults`

## Kenapa pendekatan ini dipilih

Menggabungkan `[FromRoute]`, `[FromQuery]`, dan `[FromHeader]` ke dalam satu record `[AsParameters]` menjaga signature endpoint Minimal API tetap ringkas sementara compiler tetap menyuntikkan setiap parameter terpisah secara aman. Ditambah route constraint `{id:int:min(1)}` dan return union `TypedResults`, input nol/negatif ditolak tepat di tahap routing (`404`) sebelum handler sempat berjalan dan skema respons diketahui saat kompilasi.
