// File: solusi/latihan-4/test/latihan-4.spec.ts
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createPrismaPgConnection } from '../../shared/prisma-pg-factory.js';
import {
  createMigratedSchema,
  type EphemeralSchema,
  runPrisma,
  solusiRoot,
} from '../../shared/schema-helper.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { VisitHistoryService } from '../src/visit-history.service.js';

const INDEX_NAME = 'visits_tenant_id_customer_id_visited_at_idx';
const MIGRATION_SQL = path.join(
  solusiRoot(),
  'latihan-4/prisma/migrations/20261209000702_add_visit_customer_index/migration.sql',
);

interface PlanNode {
  'Node Type': string;
  'Index Name'?: string;
  'Rows Removed by Filter'?: number;
  'Shared Hit Blocks'?: number;
  'Shared Read Blocks'?: number;
  Plans?: PlanNode[];
}

describe('Solusi Latihan 4 · index foreign key dan EXPLAIN (ANALYZE, BUFFERS)', () => {
  let schema: EphemeralSchema;
  let prisma: PrismaClient;
  let pool: Pool;
  let tenantId = '';
  let customerId = '';

  beforeAll(async () => {
    schema = await createMigratedSchema('latihan-4');
    const connection = createPrismaPgConnection(schema.schemaUrl);
    pool = connection.pool;
    prisma = new PrismaClient({ adapter: connection.adapter });

    tenantId = (await prisma.tenant.create({ data: { slug: 'a' } })).id;
    await pool.query(
      `INSERT INTO customers (id, tenant_id, name)
       SELECT uuidv7(), $1, 'Pelanggan ' || n FROM generate_series(1, 1000) AS n`,
      [tenantId],
    );
    customerId = (await pool.query<{ id: string }>('SELECT id FROM customers ORDER BY name LIMIT 1')).rows[0]?.id ?? '';
    await pool.query(
      `INSERT INTO visits (id, tenant_id, customer_id, status, amount_idr, visited_at)
       SELECT uuidv7(), $1, c.id, 'DONE', 100000, timestamptz '2026-01-01 00:00:00+00' + make_interval(mins => n)
       FROM (SELECT id, row_number() OVER () AS rn FROM customers) c,
            generate_series(1, 50) AS n`,
      [tenantId],
    );
    await pool.query('ANALYZE visits');
  });

  afterAll(async () => {
    try {
      await prisma?.$disconnect();
      await pool?.end();
    } finally {
      await schema?.cleanup();
    }
  });

  async function planOfLatest(): Promise<{ indexes: string[]; removed: number; buffers: number }> {
    const sql = `SELECT id, status, visited_at FROM visits
                 WHERE tenant_id = $1::uuid AND customer_id = $2::uuid
                 ORDER BY visited_at DESC LIMIT 10`;
    const result = await pool.query<{ 'QUERY PLAN': Array<{ Plan: PlanNode }> }>(
      `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
      [tenantId, customerId],
    );
    const root = result.rows[0]?.['QUERY PLAN'][0]?.Plan;
    if (!root) {
      throw new Error('Tidak ada rencana.');
    }
    const nodes: PlanNode[] = [];
    const visit = (node: PlanNode): void => {
      nodes.push(node);
      node.Plans?.forEach(visit);
    };
    visit(root);
    return {
      indexes: nodes.flatMap((node) => node['Index Name'] ?? []),
      removed: nodes.reduce((sum, node) => sum + (node['Rows Removed by Filter'] ?? 0), 0),
      buffers: (root['Shared Hit Blocks'] ?? 0) + (root['Shared Read Blocks'] ?? 0),
    };
  }

  it('migration kedua membuat index, dan schema.prisma tidak berselisih dengan database', async () => {
    const found = await pool.query('SELECT 1 FROM pg_indexes WHERE schemaname = $1 AND indexname = $2', [
      schema.schemaName,
      INDEX_NAME,
    ]);
    expect(found.rowCount).toBe(1);
    const output = runPrisma(
      ['migrate', 'diff', '--config', 'latihan-4/prisma.config.ts', '--from-config-datasource', '--to-schema', 'latihan-4/prisma/schema.prisma', '--exit-code'],
      schema.schemaUrl,
    );
    expect(output).toContain('No difference detected');
  });

  it('tanpa index, riwayat satu pelanggan menyaring puluhan ribu baris', async () => {
    await pool.query(`DROP INDEX IF EXISTS "${INDEX_NAME}"`);
    try {
      const plan = await planOfLatest();
      expect(plan.indexes).not.toContain(INDEX_NAME);
      expect(plan.removed + plan.buffers).toBeGreaterThan(300);
    } finally {
      await pool.query(readFileSync(MIGRATION_SQL, 'utf8'));
      await pool.query('ANALYZE visits');
    }
  });

  it('setelah SQL migration dijalankan, query memakai index dengan sedikit buffer', async () => {
    await pool.query(`DROP INDEX IF EXISTS "${INDEX_NAME}"`);
    await pool.query(readFileSync(MIGRATION_SQL, 'utf8'));
    await pool.query('ANALYZE visits');
    const plan = await planOfLatest();
    expect(plan.indexes).toContain(INDEX_NAME);
    expect(plan.removed).toBe(0);
    expect(plan.buffers).toBeLessThan(30);

    const history = await new VisitHistoryService(prisma).latest(tenantId, customerId);
    expect(history).toHaveLength(10);
    expect(history[0]?.visitedAt.toISOString()).toBe('2026-01-01T00:50:00.000Z');
  });

  it('id yang bukan UUID ditolak sebelum menjadi error database', async () => {
    await expect(new VisitHistoryService(prisma).latest('x', customerId)).rejects.toThrow(/UUID/);
  });
});
