# Solusi Latihan 1 · Refaktor Field Injection Menjadi Constructor Injection

## Kenapa solusi ini didesain demikian

1. Mengganti `@Autowired` pada field dengan constructor injection + modifier `final` memastikan `BalanceNoticeService` selalu berada dalam state lengkap dan immutable segera sesudah diinstansiasi.
2. Pada unit test murni `BalanceNoticeServiceTest`, kita langsung memanggil `new BalanceNoticeService(...)` memakai `Clock.fixed(...)` tanpa perlu menyalakan container Spring atau reflection helper `ReflectionTestUtils` sama sekali.

## Cara menguji

```powershell
mvn -B test
```
