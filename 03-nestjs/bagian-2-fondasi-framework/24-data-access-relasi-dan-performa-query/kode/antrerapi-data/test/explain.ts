// File: antrerapi-data/test/explain.ts
import type { Pool } from 'pg';

interface PlanNode {
  'Node Type': string;
  'Index Name'?: string;
  'Rows Removed by Filter'?: number;
  'Shared Hit Blocks'?: number;
  'Shared Read Blocks'?: number;
  Plans?: PlanNode[];
}

export interface PlanSummary {
  nodeTypes: string[];
  indexNames: string[];
  rowsRemoved: number;
  /** Halaman 8 kB yang disentuh, dari cache maupun disk. */
  buffers: number;
}

export async function explain(pool: Pool, sql: string, params: unknown[]): Promise<PlanSummary> {
  const result = await pool.query<{ 'QUERY PLAN': Array<{ Plan: PlanNode }> }>(
    `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
    params,
  );
  const root = result.rows[0]?.['QUERY PLAN'][0]?.Plan;
  if (!root) {
    throw new Error('EXPLAIN tidak mengembalikan rencana.');
  }
  const nodes: PlanNode[] = [];
  const visit = (node: PlanNode): void => {
    nodes.push(node);
    node.Plans?.forEach(visit);
  };
  visit(root);
  return {
    nodeTypes: nodes.map((node) => node['Node Type']),
    indexNames: nodes.flatMap((node) => node['Index Name'] ?? []),
    rowsRemoved: nodes.reduce((sum, node) => sum + (node['Rows Removed by Filter'] ?? 0), 0),
    // Angka di node akar sudah mencakup semua anaknya.
    buffers: (root['Shared Hit Blocks'] ?? 0) + (root['Shared Read Blocks'] ?? 0),
  };
}
