# Penjelasan Solusi Latihan 2 — Options Validation & `ValidateOnStart()`

## Kenapa pendekatan ini dipilih

Membaca konfigurasi dengan string mentah `IConfiguration["Warehouse:LeadDays"]` berisiko meledak terlambat di tengah request transaksi beberapa jam sesudah deployment. Mengikat ke class strongly-typed `WarehouseOptions` lalu memanggil `.ValidateDataAnnotations().ValidateOnStart()` memaksa container menjalankan seluruh aturan saat `host.StartAsync()` agar container Kubernetes yang salah konfigurasi langsung gagal menyala secara eksplisit.
