# Penjelasan Solusi Latihan 1 — Migrasi `@Value` ke `@ConfigurationProperties` Record

## Kenapa pendekatan ini dipilih

Anotasi `@Value("${bank.transfer.currency}")` tidak memberikan type safety lintas kelompok properti, gagal menggabungkan validasi deklaratif serentak, dan merepotkan constructor test bila ada sepuluh key terpisah. Java `record` beranotasi `@ConfigurationProperties` bersifat immutable, memanfaatkan constructor binding otomatis di Spring Boot 4, dan mendukung relaxed binding (`kebab-case`, `camelCase`, maupun uppercase environment variable).
