# Penjelasan Solusi Latihan 1 — Precedence Provider Konfigurasi

## Kenapa pendekatan ini dipilih

ASP.NET Core membaca provider secara berurutan sehingga sumber yang ditambahkan paling akhir memenangkan key yang sama: `appsettings.json` -> `appsettings.{Environment}.json` -> User Secrets -> environment variable (`__` sebagai pemisah hierarki agar aman di Linux/container) -> argumen command line (`--Key=Value`). Dengan merakit rantai builder yang eksplisit dan mengetes override berjenjang lewat `ConfigurationBuilder`, aturan pergantian konfigurasi per environment bisa diverifikasi tanpa mengubah kode.
