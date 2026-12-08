# Solusi · Latihan 1 · userId di MDC

Jawaban untuk Latihan 1 di [materi modul ini](../../README.md).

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
Tests run: 3, Failures: 0, Errors: 0, Skipped: 0
BUILD SUCCESS
```

## Struktur

```text
src/main/java/.../latihan1/UserContextFilter.java
src/test/java/.../latihan1/UserContextFilterTest.java
```

## Kenapa solusinya begini

`MDC.putCloseable` di dalam try-with-resources membuang key walaupun chain melempar exception, sehingga tidak ada jalur yang lupa membersihkan. Yang dibuang hanya `userId`: `MDC.clear()` akan ikut menghapus `correlationId` milik filter di depannya.

Header tanpa nilai sah diabaikan, bukan ditolak, karena filter ini bertugas memperkaya log. Menolak request adalah urusan authentication, yang baru dikerjakan di M2. Nilai dari header juga tidak boleh dipercaya sebagai identitas: siapa pun bisa mengisinya.

Test memakai `MockHttpServletRequest` dan `FilterChain` berupa lambda tanpa menyalakan Spring, karena yang diuji hanya perilaku satu filter. Karena `MockMvc` atau test seperti ini berjalan di satu thread, `MDC.get` setelah pemanggilan menunjukkan apa yang tertinggal.

## Versi dependency

| Package | Versi |
|---|---|
| `spring-boot-starter-parent` | 4.2.0 |
| `spring-boot-starter-webmvc` | dikelola parent 4.2.0 |
| `spring-boot-starter-webmvc-test` | dikelola parent 4.2.0 |
