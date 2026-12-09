-- Paket layanan dengan many-to-many explicit dan composite foreign key (Latihan 1)
-- CreateTable
CREATE TABLE "tenants" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_items" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "price_idr" BIGINT NOT NULL CHECK ("price_idr" >= 0),

    CONSTRAINT "service_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_packages" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,

    CONSTRAINT "service_packages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "package_items" (
    "tenant_id" UUID NOT NULL,
    "package_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,

    CONSTRAINT "package_items_pkey" PRIMARY KEY ("tenant_id","package_id","service_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "service_items_tenant_id_code_key" ON "service_items"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "service_items_tenant_id_id_key" ON "service_items"("tenant_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "service_packages_tenant_id_code_key" ON "service_packages"("tenant_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "service_packages_tenant_id_id_key" ON "service_packages"("tenant_id", "id");

-- CreateIndex
CREATE INDEX "package_items_tenant_id_service_id_idx" ON "package_items"("tenant_id", "service_id");

-- AddForeignKey
ALTER TABLE "service_items" ADD CONSTRAINT "service_items_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_packages" ADD CONSTRAINT "service_packages_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_items" ADD CONSTRAINT "package_items_tenant_id_package_id_fkey" FOREIGN KEY ("tenant_id", "package_id") REFERENCES "service_packages"("tenant_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "package_items" ADD CONSTRAINT "package_items_tenant_id_service_id_fkey" FOREIGN KEY ("tenant_id", "service_id") REFERENCES "service_items"("tenant_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;
