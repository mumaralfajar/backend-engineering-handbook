# Solusi · Latihan 3 · Autoboxing, Cache Wrapper & `final` Referensi (Java)

Jawaban untuk Latihan 3 di [materi modul ini](../../README.md).

## Menjalankan

```powershell
javac -d $env:TEMP\java-m2-l3 .\src\com\example\belajar\tipe\latihan3\JebakanAutoboxing.java
java -cp $env:TEMP\java-m2-l3 com.example.belajar.tipe.latihan3.JebakanAutoboxing
```

## Kenapa solusinya begini

- **Perbandingan `.equals()` / `Objects.equals()`** wajib untuk seluruh wrapper object (`Integer`, `Long`), karena `==` hanya kebetulan bernilai `true` pada rentang cache `-128..127`.
- **Penjagaan `limitDariDb != null` sebelum unboxing** mencegah `NullPointerException` saat wrapper null otomatis dibuka menjadi `int`.
