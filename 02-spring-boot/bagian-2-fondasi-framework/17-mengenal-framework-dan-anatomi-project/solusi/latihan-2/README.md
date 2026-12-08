# Solusi Latihan 2 · Simulasi `@ConditionalOnMissingBean` Auto-Configuration

## Kenapa solusi ini didesain demikian

1. Pola inti auto-configuration Spring Boot adalah menyediakan implementasi default memakai `@ConditionalOnMissingBean`, yang otomatis mengalah apabila pengguna mendaftarkan bean miliknya sendiri.
2. `ApplicationContextRunner` adalah utilitas resmi `spring-boot-test` untuk memverifikasi kondisi auto-configuration secara cepat dalam hitungan milidetik untuk skenario default maupun override.

## Cara menguji

```powershell
mvn -B test
```
