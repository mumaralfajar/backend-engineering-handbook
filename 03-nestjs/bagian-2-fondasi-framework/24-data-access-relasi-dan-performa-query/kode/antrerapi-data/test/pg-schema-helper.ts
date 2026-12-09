// File: antrerapi-data/test/pg-schema-helper.ts
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Pool } from 'pg';

export interface EphemeralSchemaContext {
  schemaName: string;
  schemaUrl: string;
  cleanup: () => Promise<void>;
}

const DEFAULT_BASE_URL = 'postgresql://postgres:postgres@localhost:5432/belajar';

export async function createEphemeralSchema(prefix = 'm24_nest'): Promise<EphemeralSchemaContext> {
  const baseUrl = process.env.DATABASE_URL ?? DEFAULT_BASE_URL;
  const schemaName = `${prefix}_${randomUUID().replaceAll('-', '').slice(0, 8)}`;
  const url = new URL(baseUrl);
  url.searchParams.set('schema', schemaName);
  const schemaUrl = url.toString();

  const pool = new Pool({ connectionString: baseUrl });
  await pool.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);

  return {
    schemaName,
    schemaUrl,
    cleanup: async (): Promise<void> => {
      await pool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
      await pool.end();
    },
  };
}

export function runPrismaCli(appRoot: string, args: string[], schemaUrl: string): string {
  const prismaBin = path.join(appRoot, 'node_modules', 'prisma', 'build', 'index.js');
  return execFileSync(process.execPath, [prismaBin, ...args], {
    cwd: appRoot,
    env: {
      ...process.env,
      DATABASE_URL: schemaUrl,
      // Advisory lock Prisma berlaku untuk seluruh database. Setiap file test punya schema
      // sendiri, jadi lock hanya membuat file yang berjalan paralel gagal dengan P1002.
      PRISMA_SCHEMA_DISABLE_ADVISORY_LOCK: '1',
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });
}

export function runPrismaMigrateDeploy(appRoot: string, schemaUrl: string): void {
  runPrismaCli(appRoot, ['migrate', 'deploy'], schemaUrl);
}

export function resolveAppRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}
