-- Satu index CONCURRENTLY per file migration agar retry sesudah kegagalan tidak membangun ulang index lain.
-- DROP membuang sisa index INVALID dari percobaan sebelumnya.
DROP INDEX CONCURRENTLY IF EXISTS idx_loan_installments_loan_id;
CREATE INDEX CONCURRENTLY idx_loan_installments_loan_id
    ON loan_installments (loan_id);
