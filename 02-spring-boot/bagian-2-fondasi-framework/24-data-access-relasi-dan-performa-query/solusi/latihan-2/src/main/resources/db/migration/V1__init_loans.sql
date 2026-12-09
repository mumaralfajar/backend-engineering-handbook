CREATE TABLE borrowers (
    id UUID PRIMARY KEY,
    cif_number VARCHAR(20) NOT NULL UNIQUE,
    full_name VARCHAR(150) NOT NULL
);

CREATE TABLE loans (
    id UUID PRIMARY KEY,
    loan_number VARCHAR(20) NOT NULL UNIQUE,
    borrower_id UUID NOT NULL REFERENCES borrowers(id),
    principal NUMERIC(19, 2) NOT NULL CHECK (principal > 0),
    status VARCHAR(20) NOT NULL CHECK (status IN ('ACTIVE', 'PAID_OFF', 'DEFAULTED'))
);

CREATE INDEX idx_loans_borrower_id ON loans (borrower_id);

CREATE TABLE collaterals (
    id UUID PRIMARY KEY,
    loan_id UUID NOT NULL REFERENCES loans(id),
    description VARCHAR(140) NOT NULL
);

CREATE INDEX idx_collaterals_loan_id ON collaterals (loan_id);
