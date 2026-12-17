-- Setup skema & role PostgreSQL RLS untuk lab Modul 28 (AntreRapi).
-- Role aplikasi non-owner & NOBYPASSRLS agar policy RLS selalu ditegakkan.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'antrerapi_app') THEN
    CREATE ROLE antrerapi_app LOGIN PASSWORD 'antrerapi_app_dev' NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS booking (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  customer_name TEXT NOT NULL,
  status TEXT NOT NULL
);

ALTER TABLE booking ENABLE ROW LEVEL SECURITY;
ALTER TABLE booking FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS booking_tenant_isolation ON booking;
CREATE POLICY booking_tenant_isolation ON booking
  USING (tenant_id = current_setting('app.tenant_id', true))
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true));

CREATE TABLE IF NOT EXISTS audit_entry (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  action TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO antrerapi_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON booking TO antrerapi_app;
-- Audit trail bersifat append-only: role aplikasi hanya boleh INSERT dan SELECT.
REVOKE ALL ON audit_entry FROM antrerapi_app;
GRANT SELECT, INSERT ON audit_entry TO antrerapi_app;
