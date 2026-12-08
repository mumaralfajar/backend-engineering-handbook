# Penjelasan Solusi Latihan 4 — Validator Kontekstual Environment 12-Factor

## Kenapa pendekatan ini dipilih

Validasi DataAnnotations seperti `[Url]` terlalu permisif untuk membedakan kebutuhan antara Development lokal (memakai `http://localhost:5099`) dan Production (harus `https://` serta menolak placeholder dev). Dengan menyuntikkan `IHostEnvironment` ke dalam `IValidateOptions<ProductionGuardOptions>`, aturan keamanan ketat hanya ditegakkan di environment non-Development saat startup.
