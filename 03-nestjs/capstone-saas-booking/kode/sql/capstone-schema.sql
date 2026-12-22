-- PostgreSQL schema + RLS untuk Capstone SaaS Booking AntreRapi.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'antrerapi_capstone_app') THEN
    CREATE ROLE antrerapi_capstone_app LOGIN PASSWORD 'antrerapi_cap_dev' NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS capstone_bookings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  service_id TEXT NOT NULL,
  slot_start TIMESTAMPTZ NOT NULL,
  customer_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED',
  version INT NOT NULL DEFAULT 1,
  idempotency_key TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, service_id, slot_start),
  UNIQUE (tenant_id, idempotency_key)
);

ALTER TABLE capstone_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE capstone_bookings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS capstone_bookings_tenant_isolation ON capstone_bookings;
CREATE POLICY capstone_bookings_tenant_isolation ON capstone_bookings
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE capstone_bookings TO antrerapi_capstone_app;
