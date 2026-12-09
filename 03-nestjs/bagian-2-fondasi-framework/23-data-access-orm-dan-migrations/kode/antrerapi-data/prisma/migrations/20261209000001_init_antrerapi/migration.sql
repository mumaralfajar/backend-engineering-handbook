-- Skema inti multi-tenant AntreRapi (Modul 23)
CREATE TYPE "TenantPlan" AS ENUM ('STARTER', 'PRO', 'ENTERPRISE');

CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "business_name" VARCHAR(120) NOT NULL,
    "plan" "TenantPlan" NOT NULL DEFAULT 'STARTER',
    "timezone" VARCHAR(40) NOT NULL DEFAULT 'Asia/Jakarta',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "outlets" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "address" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outlets_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "service_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "duration_minutes" INTEGER NOT NULL CHECK ("duration_minutes" > 0),
    "price_idr" BIGINT NOT NULL CHECK ("price_idr" >= 0),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "service_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");
CREATE UNIQUE INDEX "outlets_tenant_id_code_key" ON "outlets"("tenant_id", "code");
CREATE UNIQUE INDEX "service_items_tenant_id_code_key" ON "service_items"("tenant_id", "code");
CREATE INDEX "service_items_tenant_id_is_active_idx" ON "service_items"("tenant_id", "is_active");

ALTER TABLE "outlets"
    ADD CONSTRAINT "outlets_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "service_items"
    ADD CONSTRAINT "service_items_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
