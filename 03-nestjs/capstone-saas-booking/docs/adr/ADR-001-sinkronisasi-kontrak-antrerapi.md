# ADR-001 · Sinkronisasi Kontrak SaaS Booking Multi-tenant ↔ AntreRapi Console

- **Status:** Accepted (Fase 0 / Pra-M1)
- **Konteks:** Aplikasi frontend pendamping [AntreRapi Console](https://github.com/mumaralfajar/frontend-engineering-handbook/tree/main/01-react/capstone-saas-booking-console) (React 19 + Vite 8) sudah selesai hingga Milestone M5 memakai header `X-Tenant-Slug` dan transport SSE (`/v1/bookings/stream`), sedangkan spesifikasi backend NestJS memakai `X-Tenant` dan merencanakan Socket.IO + GraphQL pada Milestone M3.
- **Keputusan:**
  1. **Header Tenant:** Middleware/interceptor tenant di NestJS menerima **`X-Tenant-Slug`** sebagai header primer dan tetap menerima **`X-Tenant`** sebagai alias kompatibilitas mundur.
  2. **Transport Real-Time:** Endpoint **`GET /v1/bookings/stream` (Server-Sent Events)** disediakan sebagai jalur *real-time* ringan untuk AntreRapi Console (React SPA), berdampingan dengan gateway Socket.IO & GraphQL pada modul arsitektur lanjutan.
  3. **Kontrak Bersama:** Prefix `/v1/bookings`, peran `OWNER` / `ADMIN` / `STAFF`, nominal integer rupiah, zona waktu `WIB`/`WITA`/`WIT`, error `409 Conflict` berformat RFC 9457, dan header `Idempotency-Key` dipertahankan identik.
- **Konsekuensi:** Konsol React AntreRapi dapat terhubung ke backend NestJS M1–M3 tanpa perlu menulis ulang *client* SSE maupun mengubah interceptor `X-Tenant-Slug`.
