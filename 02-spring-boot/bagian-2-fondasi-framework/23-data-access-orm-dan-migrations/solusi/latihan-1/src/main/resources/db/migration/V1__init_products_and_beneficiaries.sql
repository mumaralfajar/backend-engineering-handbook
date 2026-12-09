CREATE SEQUENCE bank_products_seq START WITH 1 INCREMENT BY 50;

CREATE TABLE bank_products (
    id BIGINT PRIMARY KEY,
    code VARCHAR(24) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    min_opening_deposit NUMERIC(19, 2) NOT NULL CHECK (min_opening_deposit >= 0),
    created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE beneficiaries (
    id UUID PRIMARY KEY,
    account_number VARCHAR(20) NOT NULL,
    bank_code VARCHAR(10) NOT NULL,
    holder_name VARCHAR(120) NOT NULL,
    alias VARCHAR(80),
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_beneficiaries_bank_acc UNIQUE (bank_code, account_number)
);
