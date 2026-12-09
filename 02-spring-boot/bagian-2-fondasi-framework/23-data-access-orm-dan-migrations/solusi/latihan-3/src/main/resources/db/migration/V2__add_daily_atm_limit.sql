ALTER TABLE atm_cards
    ADD COLUMN daily_atm_limit NUMERIC(19, 2) NOT NULL DEFAULT 10000000.00
    CHECK (daily_atm_limit >= 0);
