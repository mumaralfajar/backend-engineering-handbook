# Penjelasan Solusi Latihan 3 — Urutan Prioritas `.env` dan `process.env`

## Kenapa pendekatan ini dipilih

Dalam `@nestjs/config`, file pertama dalam array `envFilePath` (`['.env.development', '.env']`) menang atas file berikutnya, sementara `process.env` dari sistem operasi maupun container selalu menang atas seluruh file `.env`. Pengujian berbasis direktori sementara (`mkdtemp`) membuktikan prioritas ini secara bersih tanpa menyentuh working directory Git.
