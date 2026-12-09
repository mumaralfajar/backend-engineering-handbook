CREATE TABLE atm_cards (
    id UUID PRIMARY KEY,
    card_number VARCHAR(16) NOT NULL UNIQUE,
    account_number VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL
);
