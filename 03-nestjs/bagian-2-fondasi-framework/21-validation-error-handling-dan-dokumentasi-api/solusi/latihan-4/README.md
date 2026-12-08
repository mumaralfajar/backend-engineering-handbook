# Solusi Latihan 4 · @nestjs/swagger dengan Zod JSON Schema di ESM

## Kenapa desain ini dipilih?

Pada `latihan-4`, `SwaggerModule.setup('docs', app, documentFactory)` menerima fungsi `() => SwaggerModule.createDocument(app, config)` dan menggunakan `z.toJSONSchema(...)` bawaan Zod v4 pada `@ApiBody({ schema: ... })`. Memanfaatkan `z.toJSONSchema` menghilangkan duplikasi dekorator `@ApiProperty()` untuk endpoint yang memakai Standard Schema Zod, sehingga skema validasi runtime dan dokumen OpenAPI `/docs-json` selalu sinkron.
