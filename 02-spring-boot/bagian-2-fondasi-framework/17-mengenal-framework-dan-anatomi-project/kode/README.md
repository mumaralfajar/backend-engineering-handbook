# Kode Contoh · Modul 17 · Mengenal Framework & Anatomi Project (Spring Boot 4.2.0)

Project Spring Boot `4.2.0` berarsitektur package-by-feature untuk domain **PT Bank Kenari Contoh** (kode bank `990`), dilengkapi script-only Maven Wrapper dan test `@SpringBootTest` + `@WebMvcTest`.

## Prasyarat

- JDK 25 LTS (Eclipse Temurin `25.0.4.1` atau lebih baru, `JAVA_HOME` menunjuk ke folder JDK 25)
- Apache Maven `3.9+` atau script Maven Wrapper (`.\mvnw.cmd`)
- PowerShell 7 (`pwsh`)

## Versi dependency (di-pin eksplisit lewat `spring-boot-starter-parent`)

- Parent POM: `org.springframework.boot:spring-boot-starter-parent:4.2.0`
- Bahasa & Runtime target: Java `25` (`spring-framework` `7.1.0`, `tomcat` `11.0.27`, `jackson` `3.1.8`)
- Starter utama: `spring-boot-starter-webmvc`, `spring-boot-devtools` (runtime, opsional), `spring-boot-starter-webmvc-test` (test, JUnit Jupiter `6.1.3`)

## Cara menjalankan aplikasi

```powershell
Set-Location .\kode\bank-anatomi
.\mvnw.cmd spring-boot:run
```

Lalu uji endpoint dengan PowerShell:

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/health
Invoke-RestMethod http://localhost:8080/api/v1/products
Invoke-RestMethod http://localhost:8080/api/v1/branches
```

## Cara menjalankan seluruh test (kode + solusi latihan)

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan: seluruh pemeriksaan (`5/5 pemeriksaan Modul 17 Spring Boot`) berstatus `LULUS`.
