# Penjelasan Solusi Latihan 4 — Externalized Secret Mount dengan `configtree:`

## Kenapa pendekatan ini dipilih

Di klaster Kubernetes maupun HashiCorp Vault Agent Injector, rahasia sering dimuatkan sebagai berkas terpisah di direktori mount (`/vault/secrets/bank/settlement/api-key`) alih-alih environment variable biasa agar tidak tampil di inspeksi proses kontainer. Fitur bawaan Spring Boot `spring.config.import=configtree:.../` memetakan langsung isi file tersebut ke properti Spring berhierarki titik.
