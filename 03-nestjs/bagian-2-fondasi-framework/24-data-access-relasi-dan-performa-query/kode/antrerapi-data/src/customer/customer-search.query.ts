// File: antrerapi-data/src/customer/customer-search.query.ts
import { Prisma, type PrismaClient } from '../generated/prisma/client.js';

export const CUSTOMER_SORTS = ['name', 'visits'] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number];

export interface CustomerSearchParams {
  tenantId: string;
  search?: string | undefined;
  sort: CustomerSort;
  limit: number;
  offset: number;
}

export interface CustomerVisitRow {
  id: string;
  name: string;
  visit_count: bigint;
  last_visit_at: Date | null;
}

// Nama kolom dan arah urut tidak bisa menjadi parameter. Pilih dari daftar tetap.
const ORDER_BY: Record<CustomerSort, Prisma.Sql> = {
  name: Prisma.sql`c.name ASC, c.id ASC`,
  visits: Prisma.sql`visit_count DESC, c.name ASC, c.id ASC`,
};

/** % dan _ dari pengguna harus dicari sebagai teks biasa, bukan wildcard. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function customerFilter({ tenantId, search }: CustomerSearchParams): Prisma.Sql {
  // Raw query tidak mewarisi filter apa pun: tenant_id wajib ditulis sendiri.
  const tenant = Prisma.sql`c.tenant_id = ${tenantId}::uuid`;
  return search ? Prisma.sql`${tenant} AND c.name ILIKE ${`%${escapeLike(search)}%`}` : tenant;
}

export async function searchCustomers(
  prisma: PrismaClient,
  params: CustomerSearchParams,
): Promise<CustomerVisitRow[]> {
  return prisma.$queryRaw<CustomerVisitRow[]>`
    SELECT c.id, c.name, count(b.id) AS visit_count, max(b.starts_at) AS last_visit_at
    FROM customers c
    LEFT JOIN bookings b
      ON b.tenant_id = c.tenant_id AND b.customer_id = c.id AND b.status = 'COMPLETED'
    WHERE ${customerFilter(params)}
    GROUP BY c.id
    ORDER BY ${ORDER_BY[params.sort]}
    LIMIT ${params.limit} OFFSET ${params.offset}`;
}

export async function countCustomers(
  prisma: PrismaClient,
  params: CustomerSearchParams,
): Promise<number> {
  const rows = await prisma.$queryRaw<Array<{ total: number }>>`
    SELECT count(*)::int AS total FROM customers c WHERE ${customerFilter(params)}`;
  return rows[0]?.total ?? 0;
}
