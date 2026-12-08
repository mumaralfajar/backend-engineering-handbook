# Penjelasan Solusi Latihan 3 — Dynamic Module (`forRoot` & `forRootAsync`)

## Kenapa pendekatan ini dipilih

Dynamic module memisahkan kode library internal (`TenantQuotaService`) dari konfigurasi tenant yang baru diketahui saat modul di-import oleh aplikasi host. Metode `forRoot` langsung mendaftarkan opsi lewat `useValue`, sedangkan `forRootAsync` memakai `useFactory` dan `inject` sehingga batas kuota dapat dihitung sesudah modul konfigurasi lain siap.
