# Kode Contoh · Modul 18 · Dependency Injection & IoC (Spring Boot 4.2.0)

Project Spring Boot `4.2.0` (`Java 25`) untuk domain **PT Bank Kenari Contoh** yang mempraktikkan `@SpringBootApplication` component scanning, `@Configuration` + `@Bean`, `@Primary` vs `@Qualifier`, `ObjectProvider` prototype scope, `@PostConstruct`/`@PreDestroy`, `@Profile`, dan `@ConditionalOnProperty`.

## Prasyarat

- JDK 25 LTS (`JAVA_HOME` menunjuk ke Eclipse Temurin `25.0.4.1` atau lebih baru)
- Apache Maven `3.9+` atau script Maven Wrapper (`.\mvnw.cmd`)
- PowerShell 7 (`pwsh`)

## Versi dependency (di-pin via `spring-boot-starter-parent`)

- Parent POM: `org.springframework.boot:spring-boot-starter-parent:4.2.0`
- Runtime target: Java `25`
- Starter: `spring-boot-starter-webmvc`, `spring-boot-starter-webmvc-test`

## Cara menjalankan aplikasi

```powershell
Set-Location .\kode\bank-di
.\mvnw.cmd spring-boot:run
```

Lalu uji endpoint dengan PowerShell:

```powershell
Invoke-RestMethod http://localhost:8080/api/v1/di/notify
Invoke-RestMethod http://localhost:8080/api/v1/di/tickets
Invoke-RestMethod http://localhost:8080/api/v1/di/channel
```

## Cara menjalankan seluruh test (kode + solusi latihan)

```powershell
pwsh -NoProfile -File .\kode\uji.ps1
```

Hasil yang diharapkan: seluruh pemeriksaan (`5/5 pemeriksaan Modul 18 Spring Boot`) berstatus `LULUS`.
