// File: antrerapi-data/src/prisma/prisma-pg-factory.ts
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

export interface PrismaPgConnection {
  pool: Pool;
  adapter: PrismaPg;
}

export function extractSchemaName(connectionString: string): string | undefined {
  const parsed = new URL(connectionString);
  const schema = parsed.searchParams.get('schema');
  return schema && schema.trim().length > 0 ? schema.trim() : undefined;
}

export function createPrismaPgConnection(connectionString: string): PrismaPgConnection {
  const schema = extractSchemaName(connectionString);
  const pool = new Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  const adapter = new PrismaPg(pool, schema ? { schema } : undefined);
  return { pool, adapter };
}
