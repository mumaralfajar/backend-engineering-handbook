// File: antrerapi-data/src/prisma/prisma-pg-factory.ts
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

export interface PrismaPgConnection {
  pool: Pool;
  adapter: PrismaPg;
}

export function extractSchemaName(connectionString: string): string | undefined {
  const parsed = new URL(connectionString);
  const schema = parsed.searchParams.get('schema')?.trim();
  if (!schema) {
    return undefined;
  }
  // Nama schema ikut disusun ke startup option, jadi bentuknya dibatasi ketat.
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(schema)) {
    throw new Error(`Nama schema PostgreSQL tidak valid: ${schema}`);
  }
  return schema;
}

export function createPrismaPgConnection(connectionString: string): PrismaPgConnection {
  const schema = extractSchemaName(connectionString);
  // search_path: dipakai $queryRaw dan TypedSQL, yang tidak diberi nama schema oleh adapter.
  // TimeZone: Prisma 7 menganggap sesi berzona UTC saat membaca dan mengirim timestamptz.
  const sessionOptions = ['-c TimeZone=UTC', ...(schema ? [`-c search_path=${schema}`] : [])];
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5000,
    options: sessionOptions.join(' '),
  });
  const adapter = new PrismaPg(pool, schema ? { schema } : undefined);
  return { pool, adapter };
}
