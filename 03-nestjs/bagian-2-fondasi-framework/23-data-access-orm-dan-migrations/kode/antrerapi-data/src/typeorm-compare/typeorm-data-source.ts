// File: antrerapi-data/src/typeorm-compare/typeorm-data-source.ts
import type { DataSourceOptions } from 'typeorm';
import { extractSchemaName } from '../prisma/prisma-pg-factory.js';
import { CreateTypeormServiceItems1765238400001 } from './migrations/1765238400001-CreateTypeormServiceItems.js';
import { TypeormServiceItemEntity } from './service-item.entity.js';

export function createTypeormPostgresOptions(connectionString: string): DataSourceOptions {
  const parsed = new URL(connectionString);
  const schema = extractSchemaName(connectionString) ?? 'public';
  parsed.searchParams.delete('schema');

  return {
    type: 'postgres',
    url: parsed.toString(),
    schema,
    // Selalu matikan synchronize di production; perubahan tabel dikendalikan via MigrationInterface.
    synchronize: false,
    migrationsRun: false,
    // synchronize: false saja belum cukup: untuk kolom uuid, TypeORM menjalankan CREATE EXTENSION
    // saat connect. 'pgcrypto' membuatnya memakai gen_random_uuid() bawaan, sama dengan migration.
    installExtensions: false,
    uuidExtension: 'pgcrypto',
    entities: [TypeormServiceItemEntity],
    migrations: [CreateTypeormServiceItems1765238400001],
  };
}
