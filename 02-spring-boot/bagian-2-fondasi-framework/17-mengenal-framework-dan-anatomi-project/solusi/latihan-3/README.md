# Solusi Latihan 3 · Embedded Tomcat, Context Path & Virtual Threads

## Kenapa solusi ini didesain demikian

1. Mengatur `server.servlet.context-path=/core` di `application.yml` langsung menggeser root path seluruh controller tanpa perlu mengubah satu pun anotasi `@RequestMapping`.
2. Mengaktifkan `spring.threads.virtual.enabled=true` membuat embedded Tomcat 11 di Java 25 melayani setiap request HTTP di atas virtual thread (`Thread.currentThread().isVirtual() == true`).
3. Pengujian memakai `@SpringBootTest(webEnvironment = RANDOM_PORT)` dan `RestClient` agar Tomcat sungguhan menyala di port sementara bebas konflik lalu menerima panggilan HTTP nyata.

## Cara menguji

```powershell
mvn -B test
```
