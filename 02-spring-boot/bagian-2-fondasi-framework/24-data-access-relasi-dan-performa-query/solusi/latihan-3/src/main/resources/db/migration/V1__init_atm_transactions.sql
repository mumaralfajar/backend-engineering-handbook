CREATE TABLE atm_transactions (
    id UUID PRIMARY KEY,
    terminal_id VARCHAR(20) NOT NULL,
    reference_number VARCHAR(30) NOT NULL UNIQUE,
    amount NUMERIC(19, 2) NOT NULL CHECK (amount > 0),
    status VARCHAR(10) NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
    occurred_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_atm_transactions_terminal ON atm_transactions (terminal_id, occurred_at DESC);
