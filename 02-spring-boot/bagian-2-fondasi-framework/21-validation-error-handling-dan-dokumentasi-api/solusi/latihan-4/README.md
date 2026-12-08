# Solusi Latihan 4 · springdoc-openapi 3.2.1 dan Swagger UI pada Spring Boot 4

## Kenapa desain ini dipilih?

Pada `latihan-4`, `springdoc-openapi-starter-webmvc-ui` versi `3.2.1` dipakai karena kompatibel dengan Spring Boot 4 / Jackson 3, sementara `pom.xml` tetap ringkas karena `@Tag`, `@Operation`, dan `@Schema` dibaca langsung dari kode controller dan record DTO. Menggunakan `@Schema(example = ..., description = ...)` menjaga contoh nilai tetap terstruktur tanpa perlu menulis file YAML OpenAPI terpisah secara manual.
