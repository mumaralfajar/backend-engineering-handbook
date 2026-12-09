// File: antrerapi-data/src/typeorm-compare/migrations/1765238400001-CreateTypeormServiceItems.ts
import type { MigrationInterface, QueryRunner } from 'typeorm';

function resolveTargetSchema(queryRunner: QueryRunner): string {
  const options = queryRunner.dataSource.options as { schema?: unknown };
  const schema =
    typeof options.schema === 'string' && options.schema.trim().length > 0
      ? options.schema.trim()
      : 'public';
  if (!/^[a-zA-Z0-9_]+$/.test(schema)) {
    throw new Error(`Nama schema PostgreSQL tidak valid: ${schema}`);
  }
  return schema;
}

export class CreateTypeormServiceItems1765238400001 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = resolveTargetSchema(queryRunner);
    await queryRunner.query(`
      CREATE TABLE "${schema}"."typeorm_service_items" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "tenant_id" UUID NOT NULL,
        "code" VARCHAR(32) NOT NULL,
        "name" VARCHAR(120) NOT NULL,
        "duration_minutes" INTEGER NOT NULL,
        "price_idr" BIGINT NOT NULL,
        "is_active" BOOLEAN NOT NULL DEFAULT true,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_typeorm_service_items" PRIMARY KEY ("id"),
        CONSTRAINT "uq_typeorm_service_tenant_code" UNIQUE ("tenant_id", "code"),
        CONSTRAINT "ck_typeorm_service_duration" CHECK ("duration_minutes" > 0),
        CONSTRAINT "ck_typeorm_service_price" CHECK ("price_idr" >= 0)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = resolveTargetSchema(queryRunner);
    await queryRunner.query(`DROP TABLE IF EXISTS "${schema}"."typeorm_service_items";`);
  }
}
