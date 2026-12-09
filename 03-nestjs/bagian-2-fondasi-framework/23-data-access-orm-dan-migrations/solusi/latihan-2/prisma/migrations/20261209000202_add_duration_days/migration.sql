ALTER TABLE "voucher_codes"
    ADD COLUMN "duration_days" INTEGER NOT NULL DEFAULT 30
    CHECK ("duration_days" > 0);
