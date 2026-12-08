# Penjelasan Solusi Latihan 3 — Multi-Profile YAML & Prioritas Properti

## Kenapa pendekatan ini dipilih

Memisahkan `application.yml` (default netral), `application-dev.yml`, dan `application-prod.yml` memastikan nilai konfigurasi antar-lingkungan terdokumentasi di satu sumber kebenaran, sementara properti profil aktif dan argumen startup tetap menang secara deterministik di puncak rantai prioritas properti Spring Boot.
