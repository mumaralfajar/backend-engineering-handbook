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

export async function createEphemeralSchema(prefix = 'm23_nest'): Promise<EphemeralSchemaContext> {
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

export function runPrismaMigrateDeploy(appRoot: string, schemaUrl: string): void {
  const prismaBin = path.join(appRoot, 'node_modules', 'prisma', 'build', 'index.js');
  execFileSync(process.execPath, [prismaBin, 'migrate', 'deploy'], {
    cwd: appRoot,
    env: { ...process.env, DATABASE_URL: schemaUrl },
    stdio: 'pipe',
  });
}

export function resolveAppRoot(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
}
