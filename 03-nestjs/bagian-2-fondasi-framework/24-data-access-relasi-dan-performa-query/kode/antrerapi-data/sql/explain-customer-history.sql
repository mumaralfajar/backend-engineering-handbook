-- Riwayat booking satu pelanggan (butuh pnpm run prisma:seed:bulk).
SET search_path = m24_demo;
SELECT c.tenant_id, c.id AS customer_id FROM customers c
JOIN tenants t ON t.id = c.tenant_id
WHERE t.slug = 'studio-beban-a' ORDER BY c.phone_e164 LIMIT 1 \gset

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, code, starts_at FROM bookings
WHERE tenant_id = :'tenant_id' AND customer_id = :'customer_id'
ORDER BY starts_at DESC, id DESC LIMIT 10;
