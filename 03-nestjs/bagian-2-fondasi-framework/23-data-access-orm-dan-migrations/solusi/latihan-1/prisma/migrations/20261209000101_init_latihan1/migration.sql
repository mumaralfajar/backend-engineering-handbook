CREATE TABLE "customer_profiles" (
    "id" UUID NOT NULL,
    "phone" VARCHAR(20) NOT NULL,
    "full_name" VARCHAR(120) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "customer_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "booking_packages" (
    "id" UUID NOT NULL,
    "tenant_slug" VARCHAR(60) NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "price_idr" BIGINT NOT NULL CHECK ("price_idr" >= 0),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "booking_packages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_profiles_phone_key" ON "customer_profiles"("phone");
CREATE UNIQUE INDEX "booking_packages_tenant_slug_code_key" ON "booking_packages"("tenant_slug", "code");
