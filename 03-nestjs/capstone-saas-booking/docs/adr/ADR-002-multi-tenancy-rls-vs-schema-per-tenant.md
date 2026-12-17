# ADR-002: Multi-tenancy Shared + RLS vs Schema-per-tenant

- **Status:** Diterima (Milestone M5)
- **Konteks:** AntreRapi menargetkan ribuan UMKM jasa (salon, barbershop, klinik, studio) dengan model langganan Free, Pro, dan Business di atas PostgreSQL + Prisma 7.

## Opsi yang Dibandingkan

| Aspek | Shared Schema + PostgreSQL RLS | Schema-per-tenant |
|---|---|---|
| **Biaya migration** | 1x `prisma migrate deploy` untuk seluruh tenant | Harus mengulang migration N kali (lambat & rawan gagal parsial saat N > 500) |
| **Connection pool** | Satu pool bersama dengan `set_config('app.tenant_id', ..., true)` lokal dalam transaksi | Prepared statement & search_path cache membengkak di pooler |
| **Noisy neighbor** | Dimitrigasi lewat rate limit per tenant, kuota plan, dan batas concurrency queue | Tetap berbagi CPU/IOPS server yang sama kecuali dipisah database |
| **Risiko kebocoran** | Dicegah berlapis: `nestjs-cls` + Prisma extension + `FORCE ROW LEVEL SECURITY` + role non-`BYPASSRLS` | Terisolasi nama schema, namun bug `search_path` di koneksi pool tetap berbahaya |

## Keputusan

AntreRapi memilih **Shared Schema + PostgreSQL RLS** memakai `nestjs-cls` (`AsyncLocalStorage`) dan Prisma client extension yang menjalankan `SELECT set_config('app.tenant_id', ..., true)` di dalam transaksi. Tenant Enterprise khusus yang mewajibkan isolasi fisik di masa depan dapat diekstrak ke database terpisah tanpa mengubah arsitektur mayoritas UMKM.
