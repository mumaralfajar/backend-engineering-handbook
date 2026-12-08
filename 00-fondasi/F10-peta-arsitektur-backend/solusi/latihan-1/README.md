# Solusi · Latihan 1 · Petakan komponen sistem klinik

Jawaban untuk Latihan 1 di [materi modul F10](../../README.md). Latihan ini studi desain, jadi tidak ada kode. Jawaban Anda boleh berbeda selama setiap komponen punya alasan.

## Peta komponen

```mermaid
flowchart LR
    P[Pasien dan admin] --> GW[Reverse proxy]
    GW --> API[API klinik]
    API --> DB[(Database relasional)]
    API --> OBJ[(Object storage)]
    W[Worker pengingat] -->|"cari janji besok"| DB
    W -->|"buat job"| Q[[Queue]]
    Q -->|"ambil job"| W
    W --> MAIL[Layanan email]
    API -.-> OBS[Observability]
    W -.-> OBS
```

## Kebutuhan ke komponen

| Kebutuhan | Komponen | Alasan |
|---|---|---|
| Pasien membuat janji temu online, admin mengunggah foto | API klinik | Satu pintu untuk authentication, hak akses, dan aturan bisnis |
| Janji temu tidak boleh bentrok | Database relasional | Butuh transaksi dan constraint (F06) |
| Foto rontgen berukuran besar | Object storage | Database menyimpan metadata dan key file saja |
| Pengingat sehari sebelumnya | Queue, worker, dan scheduler di dalam worker | Pengiriman tidak boleh bergantung pada request pengguna dan perlu retry |
| Email pengingat sampai ke pasien | Layanan email | Layanan luar, lebih masuk akal dipakai daripada mengelola server email sendiri |
| HTTPS dan satu alamat publik | Reverse proxy | TLS diakhiri di satu tempat (F04) |
| Tahu kenapa pengingat tidak terkirim | Observability | Log, metric panjang queue, dan trace |

## Yang sengaja tidak dipakai

- **Cache:** satu klinik dengan puluhan pasien per hari tidak menghasilkan beban baca yang berarti. Cache menambah risiko menampilkan jadwal basi.
- **API gateway penuh:** hanya ada satu service di belakang. Reverse proxy sudah cukup.
- **Microservices:** satu tim kecil dan satu database. Tidak ada bagian yang perlu di-deploy atau di-scale sendiri.

## Kenapa solusinya begini

Titik awalnya kebutuhan, bukan daftar teknologi. Setiap kotak tambahan harus dipasang, diamankan, dipantau, dan di-backup. Cache dan service tambahan bisa dipasang nanti ketika pengukuran menunjukkan masalah, sedangkan membongkar komponen yang telanjur dipakai biasanya lebih sulit.

Queue pun masih bisa diperdebatkan. Untuk puluhan pengingat per hari, job terjadwal yang membaca janji temu dari database dan mencatat pengingat mana yang sudah terkirim juga jawaban yang sah, dengan satu komponen lebih sedikit.

Foto rontgen dan data pasien adalah data pribadi yang sensitif. Tempat penyimpanan file harus privat, akses file lewat URL berjangka pendek, dan isi pengingat tidak menyebut tindakan medis.
