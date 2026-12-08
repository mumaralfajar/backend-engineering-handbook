# Solusi Latihan 3 · `@Profile` dan `@ConditionalOnProperty` pada Gateway

## Kenapa solusi ini didesain demikian

1. Mengombinasikan `@Profile("dev")` dan `@Profile("prod")` mengatur implementasi bean `BiFastGateway` mana yang hidup sesuai environment aktif (`@ActiveProfiles`).
2. Menambahkan `@ConditionalOnProperty(name = "bank.bifast.retry-enabled", havingValue = "true", matchIfMissing = true)` pada bean `RetryPolicy` memungkinkan tim menonaktifkan mekanisme retry sementara saat darurat lewat konfigurasi tanpa mengubah kode sumber atau meng-compile ulang aplikasi.

## Cara menguji

```powershell
mvn -B test
```
