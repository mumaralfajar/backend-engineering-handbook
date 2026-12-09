// File: antrerapi-data/src/prisma/seed-bulk.ts
// Data volume untuk mempelajari EXPLAIN dan pagination. Aman dijalankan berulang.
import 'dotenv/config';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Pool } from 'pg';
import { createPrismaPgConnection } from './prisma-pg-factory.js';

export const BULK_TENANT_SLUGS = ['studio-beban-a', 'studio-beban-b'];
const STAFF_PER_TENANT = 20;
const CUSTOMERS_PER_TENANT = 2000;
const SLOTS_PER_DAY = 8;

export async function seedBulk(pool: Pool, bookingsPerTenant: number): Promise<void> {
  for (const slug of BULK_TENANT_SLUGS) {
    await pool.query(
      `INSERT INTO tenants (id, slug, business_name) VALUES (uuidv7(), $1, 'Studio Uji Beban')
       ON CONFLICT (slug) DO NOTHING`,
      [slug],
    );
    const tenant = await pool.query<{ id: string }>('SELECT id FROM tenants WHERE slug = $1', [slug]);
    const tenantId = tenant.rows[0]?.id;

    await pool.query(
      `INSERT INTO service_items (id, tenant_id, code, name, duration_minutes, buffer_minutes, price_idr, updated_at)
       VALUES (uuidv7(), $1, 'SESI-45', 'Sesi 45 Menit', 45, 15, 100000, now())
       ON CONFLICT (tenant_id, code) DO NOTHING`,
      [tenantId],
    );
    await pool.query(
      `INSERT INTO staff (id, tenant_id, display_name)
       SELECT uuidv7(), $1, 'Staf ' || lpad(n::text, 2, '0') FROM generate_series(1, $2::int) AS n
       ON CONFLICT (tenant_id, display_name) DO NOTHING`,
      [tenantId, STAFF_PER_TENANT],
    );
    await pool.query(
      `INSERT INTO staff_services (tenant_id, staff_id, service_id)
       SELECT s.tenant_id, s.id, i.id FROM staff s
       JOIN service_items i ON i.tenant_id = s.tenant_id
       WHERE s.tenant_id = $1
       ON CONFLICT DO NOTHING`,
      [tenantId],
    );
    await pool.query(
      `INSERT INTO customers (id, tenant_id, name, phone_e164)
       SELECT uuidv7(), $1, 'Pelanggan ' || n, '+628999' || lpad(n::text, 6, '0')
       FROM generate_series(1, $2::int) AS n
       ON CONFLICT (tenant_id, phone_e164) DO NOTHING`,
      [tenantId, CUSTOMERS_PER_TENANT],
    );
    // Setiap staf mendapat 8 booking per hari, berakhir di sekitar 20 Desember 2026.
    // Banyak booking berbagi starts_at yang sama: pagination wajib punya tie-breaker.
    await pool.query(
      `WITH s AS (
         SELECT id, row_number() OVER (ORDER BY display_name) - 1 AS n FROM staff WHERE tenant_id = $1
       ), c AS (
         SELECT id, row_number() OVER (ORDER BY phone_e164) - 1 AS n FROM customers WHERE tenant_id = $1
       ), i AS (
         SELECT id FROM service_items WHERE tenant_id = $1 AND code = 'SESI-45'
       ), g AS (
         SELECT k,
                (k % $3::int) AS staff_n,
                (k * 7919 % $4::int) AS customer_n,
                timestamptz '2026-12-20 02:00:00+00'
                  - make_interval(days => (k / ($3::int * $5::int))::int)
                  + make_interval(hours => ((k / $3::int) % $5::int)::int) AS starts_at
         FROM generate_series(0, $2::int - 1) AS k
       )
       INSERT INTO bookings (id, tenant_id, staff_id, service_id, customer_id, code, status,
                             starts_at, ends_at, blocked_until, price_idr)
       SELECT uuidv7(), $1, s.id, i.id, c.id, 'BLK-' || g.k,
              (CASE WHEN g.k % 10 = 0 THEN 'CANCELLED' ELSE 'CONFIRMED' END)::"BookingStatus",
              g.starts_at, g.starts_at + interval '45 minutes', g.starts_at + interval '60 minutes', 100000
       FROM g JOIN s ON s.n = g.staff_n JOIN c ON c.n = g.customer_n CROSS JOIN i
       ON CONFLICT (tenant_id, code) DO NOTHING`,
      [tenantId, bookingsPerTenant, STAFF_PER_TENANT, CUSTOMERS_PER_TENANT, SLOTS_PER_DAY],
    );
  }
  // Statistik segar agar planner memilih rencana berdasarkan isi tabel yang sebenarnya.
  for (const table of ['bookings', 'staff', 'staff_services', 'customers', 'service_items', 'tenants']) {
    await pool.query(`VACUUM ANALYZE ${table}`);
  }
}

async function runCli(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || connectionString.trim().length === 0) {
    throw new Error('DATABASE_URL wajib disetel sebelum menjalankan seed.');
  }
  const bookingsPerTenant = Number(process.env.BULK_BOOKINGS ?? '100000');
  if (!Number.isInteger(bookingsPerTenant) || bookingsPerTenant < 1 || bookingsPerTenant > 500_000) {
    throw new Error('BULK_BOOKINGS harus bilangan bulat 1 sampai 500000.');
  }
  const { pool } = createPrismaPgConnection(connectionString);
  try {
    await seedBulk(pool, bookingsPerTenant);
    const total = await pool.query<{ total: string }>('SELECT count(*) AS total FROM bookings');
    console.log(`Seed volume selesai. Total baris bookings: ${total.rows[0]?.total}`);
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli().catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  });
}
