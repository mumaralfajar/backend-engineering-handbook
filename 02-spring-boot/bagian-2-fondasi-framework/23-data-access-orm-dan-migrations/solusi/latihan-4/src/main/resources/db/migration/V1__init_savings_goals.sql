CREATE TABLE savings_goals (
    id UUID PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL UNIQUE,
    target_amount NUMERIC(19, 2) NOT NULL CHECK (target_amount >= 0),
    daily_auto_debit NUMERIC(19, 2) NOT NULL CHECK (daily_auto_debit >= 0),
    updated_at TIMESTAMPTZ NOT NULL
);
