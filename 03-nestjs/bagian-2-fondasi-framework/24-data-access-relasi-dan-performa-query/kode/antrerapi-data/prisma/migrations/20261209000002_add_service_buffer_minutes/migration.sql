ALTER TABLE "service_items"
    ADD COLUMN "buffer_minutes" INTEGER NOT NULL DEFAULT 0
    CHECK ("buffer_minutes" >= 0);
