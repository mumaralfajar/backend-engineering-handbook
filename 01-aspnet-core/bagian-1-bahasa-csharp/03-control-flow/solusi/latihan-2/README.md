# Solusi · Latihan 2 · Antrean PO `foreach`, `continue`, dan `break` (C#)

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
dotnet run --project .\PemrosesAntreanPo.csproj
dotnet run --project .\PemrosesAntreanPo.csproj -- 5000000
```

## Kenapa solusinya begini

- **`continue`** melewati `PO-JPR-02` yang berstatus batal secara langsung tanpa menyentuh kalkulasi anggaran.
- **`break`** menghentikan pemrosesan tepat di `PO-JPR-04` ketika sisa anggaran tidak lagi mencukupi, sehingga `PO-JPR-05` di belakang tidak ikut dipotong dari antrean tanpa urutan.
