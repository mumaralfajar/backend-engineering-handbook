# Solusi · Latihan 3 · Method Overloading & `static` Local Function (C#)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\OverloadDanLocalFunc.csproj
```

## Kenapa solusinya begini

- **Signature parameter berbeda (`decimal` vs `int, decimal`)** memampukan pemanggil memakai satu nama method `HitungHargaAkhir` yang konsisten.
- **`static` local function** mengunci agar helper validasi tidak diam-diam menangkap variabel stack luar, sehingga bebas biaya alokasi closure.
