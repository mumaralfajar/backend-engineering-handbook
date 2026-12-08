# Solusi · Latihan 4 · Kalkulator Invoice Console & Stdin (C#)

Jawaban untuk Latihan 4 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\HitungInvoiceJati.csproj -- "CV Cendana Rekaan" "Dipan Jati Queen" 2 4500000 true
```

Atau menggunakan input interaktif lewat `stdin`:

```powershell
@"
CV Cendana Rekaan
Dipan Jati Queen
2
4500000
true
"@ | dotnet run --project .\HitungInvoiceJati.csproj
```

## Kenapa solusinya begini

- **Seluruh input teks di-parse via `TryParse`** (`int`, `decimal`, `bool`) sebelum dipakai berhitung sehingga kesalahan input mengembalikan pesan ke `Console.Error` dan exit code `1`.
- **Pembulatan rupiah eksplisit (`MidpointRounding.AwayFromZero`)** memastikan pajak dan diskon member selalu bulat hingga rupiah penuh tanpa penyimpangan float.
