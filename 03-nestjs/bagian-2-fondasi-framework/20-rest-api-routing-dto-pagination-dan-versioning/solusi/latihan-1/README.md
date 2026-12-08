# Solusi Latihan 1 · Controller Routing, Status Code, dan Passthrough Header

## Kenapa desain ini dipilih?

Pada `latihan-1`, decorator `@Res({ passthrough: true })` dipilih daripada `@Res()` biasa karena kita hanya ingin menyetel header `Location` pada respons `201 Created` sambil tetap membiarkan NestJS melakukan serialisasi JSON dan menjalankan pipeline interceptor secara normal. Jika memakai `@Res()` tanpa `passthrough: true` lalu memanggil `res.json(...)`, mekanisme serialisasi bawaan NestJS ikut nonaktif sehingga fitur global seperti versioning response atau class serialization nantinya terlewati.

Selain itu, tipe parameter `res` memakai interface struktural minimal `HeaderWriter` (`setHeader(name, value)`) alih-alih bergantung penuh pada `@types/express` agar controller tetap ringan dan mudah diuji.
