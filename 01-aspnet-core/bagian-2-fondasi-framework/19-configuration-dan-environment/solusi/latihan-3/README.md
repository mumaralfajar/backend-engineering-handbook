# Penjelasan Solusi Latihan 3 — Perbedaan `IOptions`, `IOptionsSnapshot`, dan `IOptionsMonitor`

## Kenapa pendekatan ini dipilih

Setiap proyek besar membutuhkan tiga kecepatan membaca konfigurasi berbeda: `IOptions<T>` (singleton statis sepanjang usia aplikasi, tercepat), `IOptionsSnapshot<T>` (scoped per permintaan HTTP sehingga otomatis memetik nilai terbaru tanpa me-restart server), dan `IOptionsMonitor<T>` (singleton berlangganan event `OnChange` + `.CurrentValue` untuk background worker). Pembandingan langsung dengan source yang bisa di-reload menunjukkan kapan memilih tiap interface.
