# Solusi · Latihan 2 · CORS di depan filter penolak

Jawaban untuk Latihan 2 di [materi modul ini](../../README.md).

## Prasyarat

| Kebutuhan | Versi | Cek dengan |
|---|---|---|
| JDK | 25 | `java -version` |
| Maven Wrapper dari `kode/bank-pipeline` | mengunduh Maven 3.9.3 | `..\..\kode\bank-pipeline\mvnw.cmd -v` |

Tidak perlu Docker atau service dari `infra/`. Set `JAVA_HOME` ke JDK 25.

## Menjalankan

Solusi ini dibuktikan lewat test, tidak perlu dijalankan sebagai server.

## Menguji

Dari folder solusi ini:

```powershell
..\..\kode\bank-pipeline\mvnw.cmd -f pom.xml test
```

Hasil yang diharapkan:

```text
Tests run: 5, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan2/
├── Latihan2Application.java   # registrasi dan urutan kedua filter
├── ClientIdFilter.java
└── RateController.java
src/test/java/.../latihan2/
├── CorsOrderTest.java
└── MvcCorsPitfallTest.java    # perilaku bila CORS hanya di Spring MVC
```

## Kenapa solusinya begini

`CorsFilter` didaftarkan dengan angka order lebih kecil daripada `ClientIdFilter`. Akibatnya preflight dijawab dan dihentikan oleh `CorsFilter`, sedangkan response `400` dari filter berikutnya sudah membawa `Access-Control-Allow-Origin` sehingga JavaScript bisa membaca error-nya.

`ClientIdFilter` sengaja tidak memeriksa preflight supaya test pertama benar-benar membuktikan urutan filter. Di aplikasi nyata, tambahkan juga pengecekan `CorsUtils.isPreFlightRequest` agar filter tetap benar bila urutannya kelak berubah.

Filter didaftarkan lewat `FilterRegistrationBean`, bukan `@Component`, supaya pola URL dan urutan terlihat di satu tempat.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc` | dikelola parent 4.2.0 |
| `spring-boot-starter-webmvc-test` | dikelola parent 4.2.0 |
