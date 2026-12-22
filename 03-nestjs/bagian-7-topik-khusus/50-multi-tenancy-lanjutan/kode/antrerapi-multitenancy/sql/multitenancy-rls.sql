-- PostgreSQL RLS setup untuk lab multi-tenancy lanjutan AntreRapi (Modul 50).
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'antrerapi_mt_app') THEN
    CREATE ROLE antrerapi_mt_app LOGIN PASSWORD 'antrerapi_mt_dev' NOSUPERUSER NOBYPASSRLS;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS mt_bookings (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE mt_bookings ENABLE ROW LEVEL SECURITY;
ALTER TABLE mt_bookings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS mt_bookings_tenant_isolation ON mt_bookings;
CREATE POLICY mt_bookings_tenant_isolation ON mt_bookings
  USING (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''))
  WITH CHECK (tenant_id = NULLIF(current_setting('app.tenant_id', true), ''));

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE mt_bookings TO antrerapi_mt_app;
