CREATE TABLE "voucher_codes" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "discount_idr" BIGINT NOT NULL CHECK ("discount_idr" >= 0),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "voucher_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "voucher_codes_code_key" ON "voucher_codes"("code");
