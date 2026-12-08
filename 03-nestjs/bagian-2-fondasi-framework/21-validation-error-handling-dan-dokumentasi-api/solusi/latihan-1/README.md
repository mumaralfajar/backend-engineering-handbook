# Solusi Latihan 1 · Validasi Standard Schema dengan Zod di NestJS 12

## Kenapa desain ini dipilih?

Pada `latihan-1`, skema `zod` dihubungkan langsung ke `@Body({ schema })` dan `@Query({ schema })` melalui `StandardSchemaValidationPipe` bawaan NestJS 12 alih-alih mendefinisikan kelas `class-validator` terpisah. Pendekatan Standard Schema menjaga satu sumber tipe TypeScript lewat `z.infer<typeof ...>`, mendukung aturan lintas-field `.refine()` secara deklaratif, dan bebas dari metadata decorator runtime untuk model baru.
