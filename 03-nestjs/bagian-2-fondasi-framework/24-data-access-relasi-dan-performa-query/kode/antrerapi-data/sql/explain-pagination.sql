-- Offset dalam dibandingkan keyset pada posisi yang sama (butuh pnpm run prisma:seed:bulk).
SET search_path = m24_demo;
SELECT id AS tenant_id FROM tenants WHERE slug = 'studio-beban-a' \gset
SELECT starts_at, id AS booking_id FROM bookings WHERE tenant_id = :'tenant_id'
ORDER BY starts_at DESC, id DESC OFFSET 90000 LIMIT 1 \gset

\echo '--- OFFSET 90000'
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, code, starts_at FROM bookings
WHERE tenant_id = :'tenant_id'
ORDER BY starts_at DESC, id DESC LIMIT 20 OFFSET 90000;

\echo '--- keyset'
EXPLAIN (ANALYZE, BUFFERS)
SELECT id, code, starts_at FROM bookings
WHERE tenant_id = :'tenant_id' AND (starts_at, id) < (:'starts_at', :'booking_id')
ORDER BY starts_at DESC, id DESC LIMIT 20;
