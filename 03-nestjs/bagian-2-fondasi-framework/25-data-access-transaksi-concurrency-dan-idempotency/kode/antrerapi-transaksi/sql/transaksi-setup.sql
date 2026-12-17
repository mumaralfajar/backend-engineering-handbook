-- Skema PostgreSQL untuk lab Modul 25 (Transaksi, Optimistic/Pessimistic Locking & Idempotency).
CREATE TABLE IF NOT EXISTS booking_slot (
  slot_key TEXT PRIMARY KEY,
  tenant_slug TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  slot_iso TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  booked_by TEXT
);

CREATE TABLE IF NOT EXISTS idempotency_record (
  idempotency_key TEXT PRIMARY KEY,
  payload_hash TEXT NOT NULL,
  booking_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
