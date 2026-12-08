# Penjelasan Solusi Latihan 1 — Standard Schema v1 (`Zod 4`) Validator

## Kenapa pendekatan ini dipilih

Spesifikasi Standard Schema v1 (`schema['~standard'].validate`) melepaskan NestJS `ConfigModule.forRoot({ validate })` dari ketergantungan kaku pada API library validator tertentu. Dengan membungkus pemanggilannya menjadi fungsi sinkron yang merangkum seluruh path dan pesan error sekaligus, aplikasi langsung gagal saat bootstrap bila satu atau lebih environment variable wajib hilang atau di luar rentang.
