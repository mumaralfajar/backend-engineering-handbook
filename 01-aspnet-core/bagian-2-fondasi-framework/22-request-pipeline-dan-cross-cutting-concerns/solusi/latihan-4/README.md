# Kode · Modul 22 · Latihan 4 · Meneruskan correlation ID ke HttpClient

Solusi untuk [Latihan 4 di materi modul](../../README.md#latihan).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| .NET SDK | 10.0.404 | `dotnet --version` |

## Menjalankan

Dari folder `solusi/latihan-4/`:

```powershell
dotnet run --project .\Latihan4.Api --urls http://localhost:5222
```

Host `ekspedisi.test` fiktif, jadi pemanggilan dari `dotnet run` akan gagal di tahap koneksi. Perilakunya diverifikasi lewat test yang mengganti primary handler dengan `FakeCarrier`.

## Menguji

```powershell
dotnet test .\Latihan4.Tests
```

Hasil yang diharapkan:

```text
Passed!  - Failed:     0, Passed:     3, Skipped:     0, Total:     3
```

## Struktur

```text
latihan-4/
├── Latihan4.Api/
└── Latihan4.Tests/
```

## Kenapa solusinya begini

- `DelegatingHandler` membuat penerusan header terjadi di satu tempat untuk semua pemanggilan client itu, bukan diulang di setiap handler endpoint.
- Handler membaca `IHttpContextAccessor`. `IHttpClientFactory` membuat DI scope sendiri untuk rantai handler, terpisah dari scope request, sehingga service scoped yang di-inject ke handler tidak berisi data request ini.
- Handler tidak menyimpan nilai di field. Instance handler dipakai ulang oleh banyak request.
- Di luar request HTTP (background job) tidak ada header yang dikarang. Job sebaiknya membawa correlation ID di datanya sendiri.
- Test paralel 20 request membuktikan ID tidak tertukar.

## Versi dependency

| Package | Versi |
|---|---|
| Microsoft.AspNetCore.Mvc.Testing | 10.0.15 |
| Microsoft.NET.Test.Sdk | 18.12.1 |
| xunit | 2.9.3 |
| xunit.runner.visualstudio | 3.1.5 |
