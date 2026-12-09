-- Relasi dan mutasi rekening (Modul 24)
CREATE TABLE customer_contacts (
    id UUID PRIMARY KEY,
    customer_id UUID NOT NULL REFERENCES customers(id),
    contact_type VARCHAR(10) NOT NULL CHECK (contact_type IN ('EMAIL', 'PHONE')),
    contact_value VARCHAR(120) NOT NULL
);

-- PostgreSQL tidak membuat index untuk kolom foreign key; tulis sendiri.
CREATE INDEX idx_customer_contacts_customer_id ON customer_contacts (customer_id);

CREATE TABLE digital_services (
    code VARCHAR(30) PRIMARY KEY,
    name VARCHAR(80) NOT NULL
);

-- Tabel penghubung many-to-many. Primary key (account_id, service_code) melayani pencarian per rekening;
-- pencarian per layanan butuh index sendiri.
CREATE TABLE account_services (
    account_id UUID NOT NULL REFERENCES accounts(id),
    service_code VARCHAR(30) NOT NULL REFERENCES digital_services(code),
    PRIMARY KEY (account_id, service_code)
);

CREATE INDEX idx_account_services_service_code ON account_services (service_code);

-- Index untuk account_id menyusul di V4.
CREATE TABLE account_entries (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES accounts(id),
    posted_at TIMESTAMPTZ NOT NULL,
    direction VARCHAR(6) NOT NULL CHECK (direction IN ('CREDIT', 'DEBIT')),
    amount NUMERIC(19, 2) NOT NULL CHECK (amount > 0),
    description VARCHAR(140) NOT NULL,
    reference_number VARCHAR(30) NOT NULL UNIQUE
);
