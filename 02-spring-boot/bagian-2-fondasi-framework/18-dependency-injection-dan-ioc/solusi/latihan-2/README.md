# Solusi Latihan 2 · Mengatasi `NoUniqueBeanDefinitionException` dengan `@Primary` dan `@Qualifier`

## Kenapa solusi ini didesain demikian

1. Ketika terdapat dua implementasi `FeeCalculator` (`bifastFee` Rp2.500,00 dan `rtgsFee` Rp30.000,00), Spring menolak ambiguitas startup dengan `NoUniqueBeanDefinitionException`.
2. Menandai `BifastFeeCalculator` dengan `@Primary` menjadikannya pilihan default ketika pemanggil tidak menyebut qualifier, sementara `@Qualifier("rtgsFee")` tetap memberi cara eksplisit memilih bean kedua di constructor.

## Cara menguji

```powershell
mvn -B test
```
