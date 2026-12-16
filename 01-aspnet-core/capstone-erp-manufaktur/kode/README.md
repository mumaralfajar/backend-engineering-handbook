# Kode Capstone · Mini ERP Manufaktur (ASP.NET Core 10 · Milestone M1)

Implementasi **Milestone M1** untuk [Capstone Mini ERP Manufaktur](../README.md): approval PR 2 tahap & larangan self-approval (`BR-05`, `BR-07`), Goods Receipt toleransi 5% & `Idempotency-Key` (`BR-09`, `BR-29`), pengeluaran stok paralel bebas negatif (`BR-11`), dan kalkulasi PPN 12% (`BR-24`).

## Menguji

```powershell
dotnet test .\MiniErp.slnx -c Release
pwsh -NoProfile -File .\uji.ps1
```
