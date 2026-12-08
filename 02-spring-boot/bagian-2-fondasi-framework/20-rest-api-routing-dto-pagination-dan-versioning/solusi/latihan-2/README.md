# Penjelasan Solusi Latihan 2 — Mapping DTO Record & Jackson 3 (`JsonMapper`)

## Kenapa pendekatan ini dipilih

Memetakan `LoanEntity` ke record `LoanPublicDto` lewat method statis eksplisit menjamin field rahasia seperti `internalCreditNote` atau `costOfFundRate` tidak pernah tersalin ke JSON. Di sisi serializer, `JsonMapper` milik **Jackson 3** (`tools.jackson.databind.json.JsonMapper`) menangani `BigDecimal` dan `Instant` ISO-8601 secara native tanpa modul tambahan serta bisa meniadakan properti `null` dengan konfigurasi `Include.NON_NULL`.
