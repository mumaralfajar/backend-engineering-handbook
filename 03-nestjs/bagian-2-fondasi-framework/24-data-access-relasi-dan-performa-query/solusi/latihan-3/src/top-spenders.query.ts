// File: solusi/latihan-3/src/top-spenders.query.ts
import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';
import { Prisma, type PrismaClient } from './generated/prisma/client.js';

export const VISIT_STATUSES = ['DONE', 'CANCELLED', 'NO_SHOW'] as const;

const paramsSchema = z.strictObject({
  tenantId: z.uuid(),
  statuses: z.array(z.enum(VISIT_STATUSES)).max(VISIT_STATUSES.length),
  minVisits: z.number().int().min(1).max(1000),
  limit: z.number().int().min(1).max(100),
});

export type TopSpendersParams = z.input<typeof paramsSchema>;

export interface TopSpenderDto {
  customerId: string;
  name: string;
  visits: number;
  totalIdr: string;
}

interface TopSpenderRow {
  id: string;
  name: string;
  visits: bigint;
  total_idr: bigint;
}

export async function topSpenders(
  prisma: PrismaClient,
  rawParams: TopSpendersParams,
): Promise<TopSpenderDto[]> {
  const parsed = paramsSchema.safeParse(rawParams);
  if (!parsed.success) {
    throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Parameter tidak valid.');
  }
  const { tenantId, statuses, minVisits, limit } = parsed.data;
  // Prisma.join menolak array kosong. Tanpa status, hasilnya memang kosong.
  if (statuses.length === 0) {
    return [];
  }
  const rows = await prisma.$queryRaw<TopSpenderRow[]>`
    SELECT c.id, c.name, count(*) AS visits, sum(v.amount_idr)::bigint AS total_idr
    FROM visits v
    JOIN customers c ON c.tenant_id = v.tenant_id AND c.id = v.customer_id
    WHERE v.tenant_id = ${tenantId}::uuid
      AND v.status IN (${Prisma.join(statuses)})
    GROUP BY c.id, c.name
    HAVING count(*) >= ${minVisits}
    ORDER BY total_idr DESC, c.id ASC
    LIMIT ${limit}`;
  return rows.map((row) => ({
    customerId: row.id,
    name: row.name,
    visits: Number(row.visits),
    totalIdr: row.total_idr.toString(),
  }));
}
