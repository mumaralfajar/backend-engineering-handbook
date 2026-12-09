CREATE TABLE loans (
    id UUID PRIMARY KEY,
    loan_number VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE loan_installments (
    id UUID PRIMARY KEY,
    loan_id UUID NOT NULL REFERENCES loans(id),
    due_date DATE NOT NULL,
    amount NUMERIC(19, 2) NOT NULL CHECK (amount > 0),
    status VARCHAR(10) NOT NULL CHECK (status IN ('PENDING', 'PAID'))
);
