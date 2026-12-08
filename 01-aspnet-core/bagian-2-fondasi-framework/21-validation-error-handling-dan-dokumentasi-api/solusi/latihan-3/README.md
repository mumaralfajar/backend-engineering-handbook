# Solusi Latihan 3 · Rantai IExceptionHandler dan IProblemDetailsService RFC 9457

## Kenapa desain ini dipilih?

Pada `latihan-3`, penanganan error dipisah menjadi rantai dua handler: `BusinessRuleHandler` yang hanya mengembalikan `true` untuk error bisnis (`409` / `422`), lalu `CatchAllExceptionHandler` sebagai pengaman terakhir (`500`) yang menyanitasi pesan internal. Keduanya menulis respons melalui `IProblemDetailsService.TryWriteAsync` bukan `WriteAsJsonAsync` langsung agar kustomisasi global `CustomizeProblemDetails` (penambahan `traceId` dan `instance`) tetap tereksekusi secara seragam.
