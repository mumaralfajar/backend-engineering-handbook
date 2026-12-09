CREATE SEQUENCE branch_seq START WITH 1 INCREMENT BY 50;

CREATE TABLE branches (
    id BIGINT PRIMARY KEY,
    code VARCHAR(16) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL
);

CREATE TABLE officers (
    id UUID PRIMARY KEY,
    branch_id BIGINT NOT NULL REFERENCES branches(id),
    full_name VARCHAR(150) NOT NULL
);

-- PostgreSQL tidak membuat index untuk foreign key.
CREATE INDEX idx_officers_branch_id ON officers (branch_id);

CREATE TABLE certifications (
    code VARCHAR(30) PRIMARY KEY,
    name VARCHAR(80) NOT NULL
);

INSERT INTO certifications (code, name)
VALUES ('KEPATUHAN', 'Sertifikasi kepatuhan'), ('KREDIT_MIKRO', 'Sertifikasi kredit mikro');

CREATE TABLE officer_certifications (
    officer_id UUID NOT NULL REFERENCES officers(id),
    certification_code VARCHAR(30) NOT NULL REFERENCES certifications(code),
    PRIMARY KEY (officer_id, certification_code)
);

CREATE INDEX idx_officer_certifications_code ON officer_certifications (certification_code);
