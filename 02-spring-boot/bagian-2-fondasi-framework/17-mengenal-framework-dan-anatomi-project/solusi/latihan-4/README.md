# Solusi Latihan 4 · Enkapsulasi Package-Private pada Package-by-Feature

## Kenapa solusi ini didesain demikian

1. `ProductCatalogStore` sengaja dideklarasikan **tanpa modifier `public`** (package-private) di dalam package `product`.
2. Compiler Java otomatis memblokir package lain seperti `audit` atau `transaction` jika mencoba mengakses `ProductCatalogStore` langsung; mereka dipaksa melewati kontrak publik `ProductCatalogService`.
3. Desain batas enkapsulasi alami bahasa Java ini menjadi fondasi menuju modular monolith (Spring Modulith) pada Bagian IV.

## Cara menguji

```powershell
mvn -B test
```
