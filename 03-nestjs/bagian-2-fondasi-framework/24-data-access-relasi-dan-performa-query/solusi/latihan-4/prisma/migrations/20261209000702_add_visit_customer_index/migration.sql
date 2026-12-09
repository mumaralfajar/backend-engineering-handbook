-- Index untuk riwayat kunjungan satu pelanggan (Latihan 4)
-- CreateIndex
CREATE INDEX "visits_tenant_id_customer_id_visited_at_idx" ON "visits"("tenant_id", "customer_id", "visited_at");
