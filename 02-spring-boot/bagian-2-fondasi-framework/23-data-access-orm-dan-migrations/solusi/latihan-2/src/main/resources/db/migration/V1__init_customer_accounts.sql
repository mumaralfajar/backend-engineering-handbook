CREATE TABLE customer_accounts (
    id UUID PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL UNIQUE,
    customer_cif VARCHAR(20) NOT NULL,
    segment VARCHAR(20) NOT NULL,
    balance NUMERIC(19, 2) NOT NULL CHECK (balance >= 0),
    status VARCHAR(20) NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX idx_customer_accounts_cif ON customer_accounts (customer_cif);
CREATE INDEX idx_customer_accounts_segment ON customer_accounts (segment);
