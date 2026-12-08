# Solusi Latihan 1 · Jakarta Bean Validation Standar untuk Nominal BigDecimal

## Kenapa desain ini dipilih?

Pada `latihan-1`, nominal transaksi menggunakan `BigDecimal` dengan kombinasi `@NotNull`, `@DecimalMin("10000.00")`, dan `@Digits(integer = 14, fraction = 2)` alih-alih `Double` atau `@Min`. Di Java, `@Min` hanya aman untuk bilangan bulat atau string sederhana yang tidak membatasi presisi sen, sedangkan `@Digits` dan `@DecimalMin` melindungi API perbankan dari pembulatan biner maupun jumlah angka desimal berlebih sejak batas controller sebelum masuk ke ledger.
