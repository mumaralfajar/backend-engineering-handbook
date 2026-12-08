# Solusi Latihan 2 · ValidationPipe dan class-validator pada Codebase Klasik

## Kenapa desain ini dipilih?

Pada `latihan-2`, opsi `whitelist: true` dan `forbidNonWhitelisted: true` dipadukan dengan `errorFormat: 'grouped'` pada `ValidationPipe` agar properti tak dikenal seperti `roleOverride` langsung ditolak `400 Bad Request` dan error kembali berkelompok per nama properti (`Record<string, string[]>`). Pola ini menjaga stabilitas dan keamanan codebase klasik NestJS selama proses migrasi bertahap menuju `StandardSchemaValidationPipe` dan Zod.
