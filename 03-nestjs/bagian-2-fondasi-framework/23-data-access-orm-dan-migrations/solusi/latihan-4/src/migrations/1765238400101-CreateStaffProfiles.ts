// File: solusi/latihan-4/src/migrations/1765238400101-CreateStaffProfiles.ts
import type { MigrationInterface, QueryRunner } from 'typeorm';

function resolveTargetSchema(queryRunner: QueryRunner): string {
  const options = queryRunner.dataSource.options as { schema?: unknown };
  const schema =
    typeof options.schema === 'string' && options.schema.trim().length > 0
      ? options.schema.trim()
      : 'public';
  if (!/^[a-zA-Z0-9_]+$/.test(schema)) {
    throw new Error(`Nama schema tidak valid: ${schema}`);
  }
  return schema;
}

export class CreateStaffProfiles1765238400101 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    const schema = resolveTargetSchema(queryRunner);
    await queryRunner.query(`
      CREATE TABLE "${schema}"."staff_profiles" (
        "id" UUID NOT NULL DEFAULT gen_random_uuid(),
        "tenant_id" UUID NOT NULL,
        "code" VARCHAR(24) NOT NULL,
        "full_name" VARCHAR(120) NOT NULL,
        "base_rate_idr" BIGINT NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "pk_staff_profiles" PRIMARY KEY ("id"),
        CONSTRAINT "uq_staff_profiles_tenant_code" UNIQUE ("tenant_id", "code"),
        CONSTRAINT "ck_staff_profiles_base_rate" CHECK ("base_rate_idr" >= 0)
      );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const schema = resolveTargetSchema(queryRunner);
    await queryRunner.query(`DROP TABLE IF EXISTS "${schema}"."staff_profiles";`);
  }
}
