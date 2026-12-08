# Solusi Latihan 4 · Prototype-in-Singleton via `ObjectProvider` & Bean Lifecycle

## Kenapa solusi ini didesain demikian

1. Meng-inject bean `@Scope("prototype")` langsung ke constructor singleton hanya membuat satu instans selamanya (captive prototype). Memakai `ObjectProvider<AuditSessionToken>` memungkinkan `AuditJobRunner` (singleton) mengambil instans prototype baru setiap kali `nextTokenId()` dipanggil.
2. `@PostConstruct` dan `@PreDestroy` dieksekusi oleh `ApplicationContext` untuk singleton bean sebelum diserahkan ke pemanggil dan sesaat sebelum konteks ditutup lewat `ConfigurableApplicationContext.close()`.

## Cara menguji

```powershell
mvn -B test
```
