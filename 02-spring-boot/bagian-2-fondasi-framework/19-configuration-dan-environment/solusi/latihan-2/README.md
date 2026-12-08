# Penjelasan Solusi Latihan 2 — Fail-Fast Startup via `@Validated` Bean Validation

## Kenapa pendekatan ini dipilih

Tanpa `@Validated` bersama `spring-boot-starter-validation`, konfigurasi seperti `minReserveIdr = -500.00` atau `routingCode` kosong diam-diam lolos saat startup. Memasang Jakarta Bean Validation pada `@ConfigurationProperties` memaksa container menggagalkan bootstrap lewat `BindValidationException` tepat ketika aplikasi menyala.
