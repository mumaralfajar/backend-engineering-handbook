# Solusi Latihan 1 · Validasi Bawaan .NET 10 dengan DataAnnotations dan IValidatableObject

## Kenapa desain ini dipilih?

Pada `latihan-1`, registrasi `builder.Services.AddValidation()` dipasangkan dengan atribut `DataAnnotations` dan `IValidatableObject` pada record request karena aturan per-field sederhana (`[Required]`, `[RegularExpression]`, `[Range]`) serta satu aturan korelasi dasar (`SampleCount <= LotSize`) tidak memerlukan dependency eksternal tambahan. Mulai .NET 10, filter validasi dihasilkan saat kompilasi (source generator) sehingga berjalan cepat tanpa refleksi runtime penuh dan otomatis menghasilkan `HttpValidationProblemDetails` RFC 9457 saat terjadi pelanggaran input.
