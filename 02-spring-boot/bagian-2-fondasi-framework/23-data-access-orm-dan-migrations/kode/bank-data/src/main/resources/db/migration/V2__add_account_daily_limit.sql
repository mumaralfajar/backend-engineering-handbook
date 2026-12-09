ALTER TABLE accounts
    ADD COLUMN daily_transfer_limit NUMERIC(19, 2) NOT NULL DEFAULT 25000000.00
    CHECK (daily_transfer_limit >= 0);
