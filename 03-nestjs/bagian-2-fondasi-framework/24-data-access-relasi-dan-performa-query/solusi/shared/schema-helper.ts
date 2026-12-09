// File: solusi/shared/schema-helper.ts
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

export interface EphemeralSchema {
  schemaName: string;
  schemaUrl: string;
  cleanup: () => Promise<void>;
}

const DEFAULT_BASE_URL = 'postgresql://postgres:postgres@localhost:5432/belajar';

export function solusiRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}

/** Membuat schema acak, menerapkan migration latihan, dan mengembalikan fungsi pembersih. */
export async function createMigratedSchema(latihan: string): Promise<EphemeralSchema> {
  const baseUrl = process.env.DATABASE_URL ?? DEFAULT_BASE_URL;
  const schemaName = `m24_nest_${latihan.replaceAll('-', '')}_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schemaName);
  const schemaUrl = url.toString();

  const pool = new Pool({ connectionString: baseUrl });
  const cleanup = async (): Promise<void> => {
    try {
      await pool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    } finally {
      await pool.end();
    }
  };
  try {
    await pool.query(`CREATE SCHEMA "${schemaName}"`);
    runPrisma(['migrate', 'deploy', '--config', `${latihan}/prisma.config.ts`], schemaUrl);
    return { schemaName, schemaUrl, cleanup };
  } catch (error: unknown) {
    await cleanup();
    throw error;
  }
}

export function runPrisma(args: string[], schemaUrl: string): string {
  const root = solusiRoot();
  const prismaBin = path.join(root, 'node_modules', 'prisma', 'build', 'index.js');
  return execFileSync(process.execPath, [prismaBin, ...args], {
    cwd: root,
    env: {
      ...process.env,
      DATABASE_URL: schemaUrl,
      // Lock Prisma berlaku untuk seluruh database; schema sementara ini milik satu test saja.
      PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: '1',
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });
}
